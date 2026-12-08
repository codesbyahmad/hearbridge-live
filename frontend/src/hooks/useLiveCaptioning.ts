'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BackendHealth, ConnectionState, InterimCaption, TranscriptSegment } from '@/lib/types';

const BACKEND_HTTP_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080';
const BACKEND_WS_URL =
  process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080/ws/stream';

function selectSupportedMimeType(): { mimeType: string; encoding: string } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', encoding: 'WEBM_OPUS' };
  }
  const candidates = [
    { mimeType: 'audio/webm;codecs=opus', encoding: 'WEBM_OPUS' },
    { mimeType: 'audio/webm', encoding: 'WEBM_OPUS' },
    { mimeType: 'audio/ogg;codecs=opus', encoding: 'OGG_OPUS' },
  ];
  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
      return candidate;
    }
  }
  return { mimeType: '', encoding: 'WEBM_OPUS' };
}

interface UseLiveCaptioningParams {
  targetLanguage: string;
  primarySpokenLanguage: string;
  alternativeSpokenLanguages: string[];
}

export function useLiveCaptioning({
  targetLanguage,
  primarySpokenLanguage,
  alternativeSpokenLanguages,
}: UseLiveCaptioningParams) {
  const [connectionState, setConnectionState] = useState<ConnectionState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [interim, setInterim] = useState<InterimCaption | null>(null);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [isRetranslating, setIsRetranslating] = useState<boolean>(false);

  const wsRef = useRef<WebSocket | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const isListeningRef = useRef<boolean>(false);

  const configRef = useRef({
    targetLanguage,
    primarySpokenLanguage,
    alternativeSpokenLanguages,
  });

  useEffect(() => {
    configRef.current = {
      targetLanguage,
      primarySpokenLanguage,
      alternativeSpokenLanguages,
    };
  }, [targetLanguage, primarySpokenLanguage, alternativeSpokenLanguages]);

  // Check backend health & Google Cloud credentials status on mount
  const refreshHealth = useCallback(async () => {
    try {
      const res = await fetch(`${BACKEND_HTTP_URL}/api/health`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const data: BackendHealth = await res.json();
        setHealth(data);
      } else {
        setHealth(null);
      }
    } catch {
      setHealth(null);
    }
  }, []);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  // Push target language changes immediately over an active WebSocket
  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && isListeningRef.current) {
      ws.send(
        JSON.stringify({
          type: 'update_config',
          targetLanguage,
        })
      );
    }
  }, [targetLanguage]);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevel(0);
  }, []);

  const startAudioMeter = useCallback((stream: MediaStream) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      audioContextRef.current = ctx;
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(dataArray);
        let sumSquares = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const normalized = (dataArray[i] - 128) / 128;
          sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / dataArray.length);
        const scaled = Math.min(100, Math.round(rms * 320));
        setAudioLevel(scaled);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Visual level meter is progressive enhancement; capture still works without it
    }
  }, []);

  const stopRecorderOnly = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
  }, []);

  const stopAll = useCallback(() => {
    isListeningRef.current = false;
    stopRecorderOnly();
    stopAudioMeter();

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setInterim(null);
    setConnectionState('idle');
  }, [stopAudioMeter, stopRecorderOnly]);

  const startMediaRecorderOnStream = useCallback(
    (stream: MediaStream, ws: WebSocket) => {
      stopRecorderOnly();

      const { mimeType, encoding } = selectSupportedMimeType();
      const options: MediaRecorderOptions = mimeType ? { mimeType } : {};
      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;

      // Send start configuration to backend before streaming binary WebM/Opus chunks
      ws.send(
        JSON.stringify({
          type: 'start',
          targetLanguage: configRef.current.targetLanguage,
          primaryLanguage: configRef.current.primarySpokenLanguage,
          alternativeLanguageCodes: configRef.current.alternativeSpokenLanguages,
          autoDetect: configRef.current.primarySpokenLanguage === 'multi',
          encoding,
          sampleRateHertz: 48000,
        })
      );

      recorder.ondataavailable = (event: BlobEvent) => {
        if (
          event.data &&
          event.data.size > 0 &&
          ws.readyState === WebSocket.OPEN &&
          isListeningRef.current
        ) {
          ws.send(event.data);
        }
      };

      recorder.onerror = () => {
        setErrorMessage('Microphone recording error occurred.');
        stopAll();
        setConnectionState('error');
      };

      recorder.start(250);
    },
    [stopAll, stopRecorderOnly]
  );

  const startListening = useCallback(async () => {
    if (isListeningRef.current) return;
    setErrorMessage(null);
    setConnectionState('connecting');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMessage(
        'Your browser does not support live MediaRecorder microphone capture. Please use a modern Chrome, Edge, or Firefox browser.'
      );
      setConnectionState('error');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 48000,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;
      startAudioMeter(stream);

      const ws = new WebSocket(BACKEND_WS_URL);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onopen = () => {
        isListeningRef.current = true;
        startMediaRecorderOnStream(stream, ws);
      };

      ws.onmessage = (event) => {
        console.log('[useLiveCaptioning] WebSocket message received:', {
          dataType: typeof event.data,
          dataLength: typeof event.data === 'string' ? event.data.length : undefined,
        });
        if (typeof event.data !== 'string') return;
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          console.error('[useLiveCaptioning] Failed to parse WebSocket message.');
          return;
        }

        console.log('[useLiveCaptioning] Parsed WebSocket message type:', msg.type);

        if (msg.type === 'status') {
          if (msg.status === 'listening') {
            setConnectionState('listening');
          }
        } else if (msg.type === 'rotate_stream') {
          // Seamlessly restart MediaRecorder to generate a fresh WebM header for Google STT
          if (isListeningRef.current && mediaStreamRef.current && ws.readyState === WebSocket.OPEN) {
            startMediaRecorderOnStream(mediaStreamRef.current, ws);
          }
        } else if (msg.type === 'transcript') {
          console.log('[useLiveCaptioning] Transcript received:', {
            isFinal: Boolean(msg.isFinal),
            transcriptLength: typeof msg.transcript === 'string' ? msg.transcript.length : 0,
          });
          if (msg.isFinal) {
            setInterim(null);
            setSegments((prev) => [
              ...prev,
              {
                id: msg.id,
                transcript: msg.transcript,
                translatedText: msg.translatedText || msg.transcript,
                detectedLanguage: msg.detectedLanguage || '',
                targetLanguage: msg.targetLanguage || configRef.current.targetLanguage,
                sameLanguage: Boolean(msg.sameLanguage),
                confidence: msg.confidence ?? null,
                translationError: msg.translationError || null,
                timestamp: msg.timestamp || new Date().toISOString(),
              },
            ]);
          } else {
            setInterim({
              id: msg.id,
              transcript: msg.transcript,
              translatedText: msg.translatedText || '',
              detectedLanguage: msg.detectedLanguage || '',
              targetLanguage: msg.targetLanguage || configRef.current.targetLanguage,
            });
          }
        } else if (msg.type === 'interim_translation') {
          setInterim((prev) => {
            if (!prev || prev.id !== msg.id) return prev;
            return {
              ...prev,
              translatedText: msg.translatedText,
              detectedLanguage: msg.detectedLanguage || prev.detectedLanguage,
              targetLanguage: msg.targetLanguage || prev.targetLanguage,
            };
          });
        } else if (msg.type === 'error') {
          setErrorMessage(msg.message || 'Streaming error from backend.');
          stopAll();
          setConnectionState('error');
        }
      };

      ws.onerror = () => {
        setErrorMessage(
          `Could not connect to streaming backend at ${BACKEND_WS_URL}. Ensure the Express server is running.`
        );
        stopAll();
        setConnectionState('error');
      };

      ws.onclose = () => {
        if (isListeningRef.current) {
          stopAll();
        }
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Microphone permission was denied or no microphone was found.';
      setErrorMessage(msg);
      stopAll();
      setConnectionState('error');
    }
  }, [startAudioMeter, startMediaRecorderOnStream, stopAll]);

  const clearTranscripts = useCallback(() => {
    setSegments([]);
    setInterim(null);
  }, []);

  const retranslateSegments = useCallback(
    async (newTargetLanguage: string) => {
      if (segments.length === 0) return;
      setIsRetranslating(true);
      try {
        const updated = await Promise.all(
          segments.map(async (seg) => {
            try {
              const res = await fetch(`${BACKEND_HTTP_URL}/api/translate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  text: seg.transcript,
                  targetLanguage: newTargetLanguage,
                  sourceLanguage: seg.detectedLanguage,
                }),
              });
              if (!res.ok) return seg;
              const data = await res.json();
              return {
                ...seg,
                translatedText: data.translatedText || seg.transcript,
                targetLanguage: newTargetLanguage,
                sameLanguage: Boolean(data.sameLanguage),
                translationError: null,
              };
            } catch {
              return seg;
            }
          })
        );
        setSegments(updated);
      } finally {
        setIsRetranslating(false);
      }
    },
    [segments]
  );

  useEffect(() => {
    return () => {
      stopAll();
    };
  }, [stopAll]);

  return {
    connectionState,
    errorMessage,
    setErrorMessage,
    segments,
    interim,
    audioLevel,
    health,
    refreshHealth,
    isRetranslating,
    startListening,
    stopListening: stopAll,
    clearTranscripts,
    retranslateSegments,
  };
}
