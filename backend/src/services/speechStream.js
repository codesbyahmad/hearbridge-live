const crypto = require('crypto');
const { DeepgramClient } = require('@deepgram/sdk');
const config = require('../config');
const { isSupportedTargetLanguage } = require('./translator');

const INTERIM_TRANSLATE_DEBOUNCE_MS = 450;

/**
 * Normalizes Deepgram language configuration from client start payload.
 */
function buildDeepgramConnectOptions(startConfig = {}) {
  const requestedPrimary =
    typeof startConfig.primaryLanguage === 'string' && startConfig.primaryLanguage.trim()
      ? startConfig.primaryLanguage.trim()
      : 'multi';

  const useMulti = requestedPrimary === 'multi' || startConfig.autoDetect !== false;

  return {
    model: 'nova-3',
    language: useMulti ? 'multi' : requestedPrimary,
    punctuate: true,
    interim_results: true,
    smart_format: true,
  };
}

/**
 * Creates and opens a Deepgram v5 live transcription connection.
 */
async function createSpeechStream({
  apiKey,
  connectOptions,
  onTranscript,
  onOpen,
  onError,
  onClose,
  deepgramClient = null,
  logger = console,
}) {
  const deepgram = deepgramClient || new DeepgramClient({ apiKey });
  // The SDK handles the Authorization header internally
  const connection = await deepgram.listen.v1.connect({
    ...connectOptions,
    Authorization: `Token ${apiKey}`,
  });

  let isReady = false;

  connection.on('open', () => {
    isReady = true;
    logger.log('[speechStream] Deepgram WebSocket connection opened.');
    if (onOpen) onOpen();
  });

  connection.on('message', (rawData) => {
    logger.log('[speechStream] Deepgram message received.');
    try {
      // In v5, the raw message sometimes comes as a Buffer or String that needs parsing
      const data = typeof rawData === 'string'
        ? JSON.parse(rawData)
        : Buffer.isBuffer(rawData)
          ? JSON.parse(rawData.toString())
          : rawData;

      logger.log('[speechStream] Deepgram message type:', data?.type);
      if (data.type !== 'Results') return;

      const alt = data.channel?.alternatives?.[0];
      if (!alt) return;

      const transcript = alt.transcript;
      if (!transcript) return;

      const isFinal = Boolean(data.is_final);
      logger.log('[speechStream] Deepgram transcript received:', {
        isFinal,
        transcriptLength: transcript.length,
      });
      const detectedLanguage = alt.languages?.[0] || alt.words?.[0]?.language || '';
      const confidence = typeof alt.confidence === 'number' ? alt.confidence : null;

      if (onTranscript) {
        onTranscript({
          transcript,
          isFinal,
          detectedLanguage,
          confidence,
        });
      }
    } catch (err) {
      logger.error('[speechStream] Error parsing Deepgram message:', err);
    }
  });

  connection.on('error', (error) => {
    logger.error('[speechStream] Deepgram WebSocket error:', error?.message || error);
    if (onError) onError(error);
  });

  connection.on('close', () => {
    isReady = false;
    logger.log('[speechStream] Deepgram WebSocket connection closed.');
    if (onClose) onClose();
  });

  // Wait for the connection to be fully open before returning
  connection.connect();
  await connection.waitForOpen();
  isReady = true;

  return {
    sendAudio: (audioBuffer) => {
      if (!isReady || connection.readyState !== 1) return;
      const rawBuffer = Buffer.isBuffer(audioBuffer) ? audioBuffer : Buffer.from(audioBuffer);
      connection.sendMedia(rawBuffer);
    },
    close: () => {
      isReady = false;
      try {
        if (connection.readyState === 1) {
          connection.sendCloseStream({ type: 'CloseStream' });
        }
      } catch { /* ignore */ }
      try {
        connection.close();
      } catch { /* ignore */ }
    },
  };
}

function attachSpeechStreamHandler(ws, translator, logger = console) {
  let speechSession = null;
  let isStarting = false;
  let pendingAudioQueue = [];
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
    isStarting = false;
    pendingAudioQueue = [];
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
    isStarting = true;

    try {
      const session = await createSpeechStream({
        apiKey: config.deepgramApiKey,
        connectOptions,
        logger,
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
              if (interimTranslateTimer) clearTimeout(interimTranslateTimer);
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
                } catch { /* non-fatal */ }
              }, INTERIM_TRANSLATE_DEBOUNCE_MS);
            }
          }
        },
      });

      if (isClosing || !isStarting) {
        session.close();
        return;
      }

      isStarting = false;
      speechSession = session;

      while (pendingAudioQueue.length > 0) {
        const queuedBuffer = pendingAudioQueue.shift();
        speechSession.sendAudio(queuedBuffer);
      }

      sendJson({
        type: 'status',
        status: 'listening',
        language: connectOptions.language,
        targetLanguage: currentTargetLanguage,
      });
    } catch (err) {
      isStarting = false;
      pendingAudioQueue = [];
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
      const audioBuffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
      if (speechSession) {
        speechSession.sendAudio(audioBuffer);
      } else if (isStarting && pendingAudioQueue.length < 100) {
        pendingAudioQueue.push(audioBuffer);
      }
      return;
    }

    let msg;
    try {
      msg = JSON.parse(data.toString());
    } catch {
      sendJson({ type: 'error', code: 'INVALID_MESSAGE', message: 'Control messages must be valid JSON.' });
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
        sendJson({ type: 'error', code: 'UNKNOWN_MESSAGE_TYPE', message: `Unknown message type: ${msg.type}` });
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