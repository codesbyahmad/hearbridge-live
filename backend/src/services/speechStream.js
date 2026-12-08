const crypto = require('crypto');
const { DeepgramClient } = require('@deepgram/sdk');
const config = require('../config');
const { isSupportedTargetLanguage } = require('./translator');

const INTERIM_TRANSLATE_DEBOUNCE_MS = 450;

/**
 * Normalizes Deepgram language configuration from client start payload.
 * Uses 'multi' by default for automatic multilingual spoken language detection.
 */
function buildDeepgramConnectOptions(startConfig = {}) {
  const requestedPrimary =
    typeof startConfig.primaryLanguage === 'string' && startConfig.primaryLanguage.trim()
      ? startConfig.primaryLanguage.trim()
      : 'multi';

  // Nova-3 supports language: 'multi' for automatic multilingual detection
  const useMulti = requestedPrimary === 'multi' || startConfig.autoDetect !== false;

  return {
    model: 'nova-3',
    language: useMulti ? 'multi' : requestedPrimary,
    punctuate: true,
    interim_results: true,
    smart_format: true,
  };
}

async function createSpeechStream({ apiKey, connectOptions, onTranscript, onOpen, onError, onClose }) {
  const deepgram = new DeepgramClient({ apiKey });
  const connection = await deepgram.listen.v1.connect(connectOptions);

  let isOpen = false;
  let pendingChunks = [];

  connection.on('open', () => {
    isOpen = true;
    while (pendingChunks.length > 0) {
      const chunk = pendingChunks.shift();
      try {
        connection.sendMedia(chunk);
      } catch (err) {
        if (onError) onError(err);
      }
    }
    if (onOpen) onOpen();
  });

  connection.on('message', (data) => {
    if (!data || data.type !== 'Results') return;
    const alt = data.channel?.alternatives?.[0];
    const transcript = alt?.transcript;
    if (!transcript) return;

    const isFinal = Boolean(data.is_final);
    const detectedLanguage =
      alt.languages?.[0] ||
      alt.words?.[0]?.language ||
      '';
    const confidence = typeof alt.confidence === 'number' ? alt.confidence : null;

    if (onTranscript) {
      onTranscript({
        transcript,
        isFinal,
        detectedLanguage,
        confidence,
      });
    }
  });

  connection.on('error', (error) => {
    if (onError) onError(error);
  });

  connection.on('close', () => {
    isOpen = false;
    pendingChunks = [];
    if (onClose) onClose();
  });

  return {
    sendAudio: (audioBuffer) => {
      if (isOpen && connection.readyState === 1) {
        connection.sendMedia(audioBuffer);
      } else {
        // Buffer initial WebM/Opus header + audio frames until Deepgram socket opens
        if (pendingChunks.length < 100) {
          pendingChunks.push(audioBuffer);
        }
      }
    },
    close: () => {
      pendingChunks = [];
      try {
        if (connection.readyState === 1) {
          connection.sendCloseStream({ type: 'CloseStream' });
        }
      } catch {
        // ignore close stream error
      }
      try {
        connection.close();
      } catch {
        // ignore close error
      }
    },
  };
}

function attachSpeechStreamHandler(ws, translator, logger = console) {
  let speechSession = null;
  let interimTranslateTimer = null;
  let currentTargetLanguage = 'en-US';
  let activeSegmentId = crypto.randomUUID();
  let isClosing = false;
  let lastInterimSeq = 0;

  function sendJson(payload) {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function cleanupStream() {
    if (interimTranslateTimer) {
      clearTimeout(interimTranslateTimer);
      interimTranslateTimer = null;
    }
    if (speechSession) {
      speechSession.close();
      speechSession = null;
    }
  }

  async function startStream(startConfig = {}) {
    cleanupStream();

    const dgStatus = config.getDeepgramStatus();
    if (!dgStatus.ready) {
      sendJson({
        type: 'error',
        code: 'DEEPGRAM_KEY_MISSING',
        message: 'DEEPGRAM_API_KEY is missing in backend/.env.',
      });
      return;
    }

    if (startConfig.targetLanguage && isSupportedTargetLanguage(startConfig.targetLanguage)) {
      currentTargetLanguage = startConfig.targetLanguage;
    }

    const connectOptions = buildDeepgramConnectOptions(startConfig);

    try {
      speechSession = await createSpeechStream({
        apiKey: config.deepgramApiKey,
        connectOptions,
        onOpen: () => {
          sendJson({
            type: 'status',
            status: 'listening',
            language: connectOptions.language,
            targetLanguage: currentTargetLanguage,
          });
        },
        onError: (err) => {
          logger.error('[speechStream] Deepgram error:', err?.message || err);
          cleanupStream();
          sendJson({
            type: 'error',
            code: 'DEEPGRAM_STREAM_ERROR',
            message: err?.message || 'Deepgram streaming error occurred.',
          });
        },
        onClose: () => {
          speechSession = null;
        },
        onTranscript: async ({ transcript, isFinal, detectedLanguage, confidence }) => {
          const targetAtEvent = currentTargetLanguage;

          if (isFinal) {
            if (interimTranslateTimer) {
              clearTimeout(interimTranslateTimer);
              interimTranslateTimer = null;
            }
            const segmentId = activeSegmentId;
            activeSegmentId = crypto.randomUUID();
            lastInterimSeq += 1;

            let translatedText = transcript;
            let translationError = null;
            let sameLanguage = false;
            let resolvedSource = detectedLanguage;

            try {
              const translation = await translator.translateText({
                text: transcript,
                targetLanguage: targetAtEvent,
                sourceLanguage: detectedLanguage,
              });
              translatedText = translation.translatedText;
              sameLanguage = translation.sameLanguage;
              resolvedSource = translation.detectedSourceLanguage || detectedLanguage;
            } catch (err) {
              logger.error('[speechStream] Final translation failed:', err.message);
              translationError = err.message;
            }

            sendJson({
              type: 'transcript',
              id: segmentId,
              isFinal: true,
              transcript,
              translatedText,
              detectedLanguage: resolvedSource,
              targetLanguage: targetAtEvent,
              sameLanguage,
              confidence,
              translationError,
              timestamp: new Date().toISOString(),
            });
          } else {
            const seq = ++lastInterimSeq;
            sendJson({
              type: 'transcript',
              id: activeSegmentId,
              isFinal: false,
              transcript,
              translatedText: null,
              detectedLanguage,
              targetLanguage: targetAtEvent,
              confidence,
              timestamp: new Date().toISOString(),
            });

            if (config.translateInterimResults) {
              if (interimTranslateTimer) {
                clearTimeout(interimTranslateTimer);
              }
              interimTranslateTimer = setTimeout(async () => {
                if (seq !== lastInterimSeq || isClosing) return;
                try {
                  const translation = await translator.translateText({
                    text: transcript,
                    targetLanguage: currentTargetLanguage,
                    sourceLanguage: detectedLanguage,
                  });
                  if (seq !== lastInterimSeq || isClosing) return;
                  sendJson({
                    type: 'interim_translation',
                    id: activeSegmentId,
                    translatedText: translation.translatedText,
                    detectedLanguage: translation.detectedSourceLanguage || detectedLanguage,
                    targetLanguage: currentTargetLanguage,
                    sameLanguage: translation.sameLanguage,
                  });
                } catch {
                  // Interim translation errors are non-fatal
                }
              }, INTERIM_TRANSLATE_DEBOUNCE_MS);
            }
          }
        },
      });

      // Notify frontend immediately that socket pipeline is active while Deepgram finishes handshake
      sendJson({
        type: 'status',
        status: 'listening',
        language: connectOptions.language,
        targetLanguage: currentTargetLanguage,
      });
    } catch (err) {
      logger.error('[speechStream] Failed to start Deepgram stream:', err?.message || err);
      sendJson({
        type: 'error',
        code: 'DEEPGRAM_INIT_ERROR',
        message: err?.message || 'Failed to initialize Deepgram stream.',
      });
    }
  }

  ws.on('message', (data, isBinary) => {
    if (isBinary) {
      if (speechSession) {
        speechSession.sendAudio(data);
      }
      return;
    }

    let msg;
    try {
      msg = JSON.parse(data.toString());
    } catch {
      sendJson({
        type: 'error',
        code: 'INVALID_MESSAGE',
        message: 'Control messages must be valid JSON.',
      });
      return;
    }

    switch (msg.type) {
      case 'start':
        startStream(msg);
        break;
      case 'update_config':
        if (msg.targetLanguage && isSupportedTargetLanguage(msg.targetLanguage)) {
          currentTargetLanguage = msg.targetLanguage;
          sendJson({
            type: 'status',
            status: speechSession ? 'listening' : 'idle',
            targetLanguage: currentTargetLanguage,
          });
        }
        break;
      case 'stop':
        cleanupStream();
        sendJson({ type: 'status', status: 'stopped' });
        break;
      case 'ping':
        sendJson({ type: 'pong', timestamp: Date.now() });
        break;
      default:
        sendJson({
          type: 'error',
          code: 'UNKNOWN_MESSAGE_TYPE',
          message: `Unknown control message type: ${msg.type}`,
        });
    }
  });

  ws.on('close', () => {
    isClosing = true;
    cleanupStream();
  });

  ws.on('error', (err) => {
    logger.error('[speechStream] WebSocket error:', err.message);
    isClosing = true;
    cleanupStream();
  });
}

module.exports = {
  createSpeechStream,
  attachSpeechStreamHandler,
  buildDeepgramConnectOptions,
};
