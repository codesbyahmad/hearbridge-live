'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Languages, Mic, Trash2 } from 'lucide-react';
import {
  formatLanguageLabel,
  getTargetLanguageMeta,
  isRtlLanguage,
  ThemePalette,
} from '@/lib/languages';
import { InterimCaption, LayoutMode, TranscriptSegment } from '@/lib/types';

interface TranscriptPanelsProps {
  theme: ThemePalette;
  layoutMode: LayoutMode;
  fontSize: number;
  relaxedSpacing: boolean;
  showMetadata: boolean;
  targetLanguage: string;
  segments: TranscriptSegment[];
  interim: InterimCaption | null;
  isListening: boolean;
  onClear: () => void;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function TranscriptPanels({
  theme,
  layoutMode,
  fontSize,
  relaxedSpacing,
  showMetadata,
  targetLanguage,
  segments,
  interim,
  isListening,
  onClear,
}: TranscriptPanelsProps) {
  const originalScrollRef = useRef<HTMLDivElement | null>(null);
  const translatedScrollRef = useRef<HTMLDivElement | null>(null);
  const [copiedSide, setCopiedSide] = useState<'original' | 'translated' | null>(null);

  const targetMeta = getTargetLanguageMeta(targetLanguage);
  const targetIsRtl = targetMeta.rtl;

  useEffect(() => {
    if (originalScrollRef.current) {
      originalScrollRef.current.scrollTop = originalScrollRef.current.scrollHeight;
    }
    if (translatedScrollRef.current) {
      translatedScrollRef.current.scrollTop = translatedScrollRef.current.scrollHeight;
    }
  }, [segments, interim]);

  const handleCopy = async (side: 'original' | 'translated') => {
    const lines = segments.map((s) =>
      side === 'original' ? s.transcript : s.translatedText
    );
    if (interim) {
      const extra =
        side === 'original' ? interim.transcript : interim.translatedText;
      if (extra) lines.push(extra);
    }
    const text = lines.join('\n').trim();
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      setCopiedSide(side);
      setTimeout(() => setCopiedSide(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleDownload = () => {
    if (segments.length === 0) return;
    const content = segments
      .map(
        (s) =>
          `[${formatTime(s.timestamp)}] (${s.detectedLanguage || 'auto'} -> ${
            s.targetLanguage
          })\nOriginal: ${s.transcript}\nTranslated: ${s.translatedText}\n`
      )
      .join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `hearbridge-transcript-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const textStyle: React.CSSProperties = {
    fontSize: `${fontSize}px`,
    lineHeight: relaxedSpacing ? 1.65 : 1.38,
    letterSpacing: relaxedSpacing ? '0.02em' : 'normal',
  };

  const latestDetectedLang =
    interim?.detectedLanguage ||
    segments[segments.length - 1]?.detectedLanguage ||
    '';

  const gridClass =
    layoutMode === 'split'
      ? 'grid grid-cols-1 gap-5 lg:grid-cols-2'
      : 'grid grid-cols-1 gap-5';

  const panelHeightClass =
    layoutMode === 'split'
      ? 'h-[54vh] min-h-[360px] max-h-[680px]'
      : 'h-[36vh] min-h-[260px] max-h-[460px]';

  return (
    <div className="space-y-3">
      {/* Shared quick action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={`text-sm font-medium ${theme.mutedText}`}>
          {segments.length} finalized {segments.length === 1 ? 'caption' : 'captions'}
          {latestDetectedLang
            ? ` · Auto-detected spoken language: ${formatLanguageLabel(latestDetectedLang)}`
            : ''}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={segments.length === 0}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border-2 ${theme.border} ${theme.elevatedBg} px-3.5 py-1.5 text-sm font-bold disabled:opacity-40`}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export .TXT
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={segments.length === 0 && !interim}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border-2 ${theme.border} ${theme.elevatedBg} px-3.5 py-1.5 text-sm font-bold disabled:opacity-40`}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear (Alt+C)
          </button>
        </div>
      </div>

      {/* Dual Caption Panels */}
      <div className={gridClass}>
        {/* Original Live Transcription Panel */}
        <section
          aria-labelledby="original-panel-heading"
          className={`flex flex-col overflow-hidden rounded-2xl border-2 ${theme.border} ${theme.surfaceBg} shadow-lg`}
        >
          <header className={`flex items-center justify-between gap-3 border-b-2 ${theme.border} ${theme.elevatedBg} px-5 py-3.5`}>
            <div className="flex items-center gap-2.5">
              <Mic className="h-5 w-5" aria-hidden="true" />
              <div>
                <h2 id="original-panel-heading" className="text-base font-extrabold tracking-tight">
                  Original Speech Transcription
                </h2>
                <p className={`text-xs font-medium ${theme.mutedText}`}>
                  Automatic spoken language detection
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleCopy('original')}
              disabled={segments.length === 0 && !interim}
              aria-label="Copy original transcription"
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border ${theme.border} ${theme.surfaceBg} px-3 py-1 text-xs font-bold disabled:opacity-40`}
            >
              {copiedSide === 'original' ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </header>

          <div
            ref={originalScrollRef}
            aria-live="polite"
            aria-atomic="false"
            className={`${panelHeightClass} overflow-y-auto px-6 py-5`}
          >
            {segments.length === 0 && !interim ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className={`text-lg font-semibold ${theme.mutedText}`}>
                  {isListening
                    ? 'Listening for speech… speak clearly into your microphone.'
                    : 'Press "Start Live Captions" to begin real-time transcription.'}
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {segments.map((seg) => {
                  const rtl = isRtlLanguage(seg.detectedLanguage);
                  return (
                    <article
                      key={seg.id}
                      dir={rtl ? 'rtl' : 'ltr'}
                      className="rounded-xl border border-current/10 bg-current/[0.03] px-4 py-3"
                    >
                      {showMetadata && (
                        <div
                          dir="ltr"
                          className={`mb-2 flex flex-wrap items-center gap-2 text-xs font-bold ${theme.mutedText}`}
                        >
                          <span className={`rounded-md border px-2 py-0.5 ${theme.badgeBg} ${theme.badgeText}`}>
                            {formatLanguageLabel(seg.detectedLanguage || 'auto')}
                          </span>
                          <span>{formatTime(seg.timestamp)}</span>
                        </div>
                      )}
                      <p className={`font-semibold break-words ${theme.originalText}`} style={textStyle}>
                        {seg.transcript}
                      </p>
                    </article>
                  );
                })}

                {interim && (
                  <article
                    dir={isRtlLanguage(interim.detectedLanguage) ? 'rtl' : 'ltr'}
                    className={`rounded-xl border-2 border-dashed ${theme.border} px-4 py-3 opacity-90`}
                  >
                    <div dir="ltr" className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                      <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
                      <span>Live Captioning…</span>
                    </div>
                    <p className={`font-semibold break-words ${theme.originalText}`} style={textStyle}>
                      {interim.transcript}
                    </p>
                  </article>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Translated Output Panel */}
        <section
          aria-labelledby="translated-panel-heading"
          className={`flex flex-col overflow-hidden rounded-2xl border-2 ${theme.border} ${theme.surfaceBg} shadow-lg`}
        >
          <header className={`flex items-center justify-between gap-3 border-b-2 ${theme.border} ${theme.elevatedBg} px-5 py-3.5`}>
            <div className="flex items-center gap-2.5">
              <Languages className="h-5 w-5" aria-hidden="true" />
              <div>
                <h2 id="translated-panel-heading" className="text-base font-extrabold tracking-tight">
                  Translated Output — {targetMeta.name}
                </h2>
                <p className={`text-xs font-medium ${theme.mutedText}`}>
                  Native: {targetMeta.nativeName} · Direction: {targetIsRtl ? 'Right-to-Left' : 'Left-to-Right'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleCopy('translated')}
              disabled={segments.length === 0 && !interim?.translatedText}
              aria-label="Copy translated captions"
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border ${theme.border} ${theme.surfaceBg} px-3 py-1 text-xs font-bold disabled:opacity-40`}
            >
              {copiedSide === 'translated' ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </header>

          <div
            ref={translatedScrollRef}
            aria-live="polite"
            aria-atomic="false"
            className={`${panelHeightClass} overflow-y-auto px-6 py-5`}
          >
            {segments.length === 0 && !interim?.translatedText ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className={`text-lg font-semibold ${theme.mutedText}`}>
                  Translations in {targetMeta.name} ({targetMeta.nativeName}) will appear here in real time.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {segments.map((seg) => {
                  const rtl = isRtlLanguage(seg.targetLanguage || targetLanguage);
                  return (
                    <article
                      key={seg.id}
                      dir={rtl ? 'rtl' : 'ltr'}
                      className="rounded-xl border border-current/10 bg-current/[0.03] px-4 py-3"
                    >
                      {showMetadata && (
                        <div
                          dir="ltr"
                          className={`mb-2 flex flex-wrap items-center gap-2 text-xs font-bold ${theme.mutedText}`}
                        >
                          <span className={`rounded-md border px-2 py-0.5 ${theme.badgeBg} ${theme.badgeText}`}>
                            {formatLanguageLabel(seg.targetLanguage)}
                          </span>
                          {seg.sameLanguage && (
                            <span className="opacity-80">Same language as speech</span>
                          )}
                          {seg.translationError && (
                            <span className="text-rose-400">
                              Translation fallback ({seg.translationError})
                            </span>
                          )}
                        </div>
                      )}
                      <p className={`font-bold break-words ${theme.translatedText}`} style={textStyle}>
                        {seg.translatedText}
                      </p>
                    </article>
                  );
                })}

                {interim && (interim.translatedText || interim.transcript) && (
                  <article
                    dir={targetIsRtl ? 'rtl' : 'ltr'}
                    className={`rounded-xl border-2 border-dashed ${theme.border} px-4 py-3 opacity-90`}
                  >
                    <div dir="ltr" className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                      <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-sky-400" />
                      <span>Translating Live…</span>
                    </div>
                    <p className={`font-bold break-words ${theme.translatedText}`} style={textStyle}>
                      {interim.translatedText || '…'}
                    </p>
                  </article>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
