'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Columns2,
  Ear,
  Globe,
  Mic,
  MicOff,
  RefreshCw,
  Rows2,
  SlidersHorizontal,
  Volume2,
} from 'lucide-react';
import { AccessibilityPanel } from '@/components/AccessibilityPanel';
import { TranscriptPanels } from '@/components/TranscriptPanels';
import { useLiveCaptioning } from '@/hooks/useLiveCaptioning';
import {
  CONTRAST_THEMES,
  SPOKEN_LANGUAGE_CANDIDATES,
  TARGET_LANGUAGES,
} from '@/lib/languages';
import { ContrastTheme, LayoutMode } from '@/lib/types';

export default function HomePage() {
  const [targetLanguage, setTargetLanguage] = useState<string>('ur');
  const [primarySpoken, setPrimarySpoken] = useState<string>('multi');
  const [altSpoken, setAltSpoken] = useState<string[]>(['ur-PK', 'hi-IN', 'ar-SA']);

  const [contrastTheme, setContrastTheme] = useState<ContrastTheme>('daylight');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('split');
  const [fontSize, setFontSize] = useState<number>(30);
  const [relaxedSpacing, setRelaxedSpacing] = useState<boolean>(true);
  const [showMetadata, setShowMetadata] = useState<boolean>(true);
  const [a11yOpen, setA11yOpen] = useState<boolean>(false);
  const [spokenPoolOpen, setSpokenPoolOpen] = useState<boolean>(false);

  const theme = CONTRAST_THEMES[contrastTheme];

  const {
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
    stopListening,
    clearTranscripts,
    retranslateSegments,
  } = useLiveCaptioning({
    targetLanguage,
    primarySpokenLanguage: primarySpoken,
    alternativeSpokenLanguages: altSpoken,
  });

  const isListening = connectionState === 'listening';
  const isConnecting = connectionState === 'connecting';

  // Keyboard shortcuts for accessibility (Alt+M, Alt+L, Alt+C)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'm') {
        e.preventDefault();
        if (isListening || isConnecting) {
          stopListening();
        } else {
          startListening();
        }
      } else if (key === 'l') {
        e.preventDefault();
        setLayoutMode((prev) => (prev === 'split' ? 'stacked' : 'split'));
      } else if (key === 'c') {
        e.preventDefault();
        clearTranscripts();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clearTranscripts, isConnecting, isListening, startListening, stopListening]);

  const toggleAlternativeSpoken = (code: string) => {
    if (code === primarySpoken) return;
    setAltSpoken((prev) => {
      if (prev.includes(code)) {
        return prev.filter((c) => c !== code);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), code];
      }
      return [...prev, code];
    });
  };

  const handlePrimaryChange = (code: string) => {
    setPrimarySpoken(code);
    setAltSpoken((prev) => prev.filter((c) => c !== code));
  };

  const handleTargetLanguageChange = (newCode: string) => {
    setTargetLanguage(newCode);
  };

  return (
    <div className={`min-h-screen transition-colors duration-200 ${theme.pageBg}`}>
      <a
        href="#captions-region"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-sky-400 focus:px-4 focus:py-2 focus:font-bold focus:text-slate-950"
      >
        Skip to live captions
      </a>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8">
        {/* Top Header */}
        <header className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 ${theme.border} ${theme.surfaceBg} px-5 py-4 shadow-md`}>
          <div className="flex items-center gap-3.5">
            <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${theme.accentBg} ${theme.accentText}`}>
              <Ear className="h-7 w-7" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                HearBridge Live
              </h1>
              <p className={`text-sm font-medium ${theme.mutedText}`}>
                Real-Time Speech-to-Text &amp; Multilingual Translation for Accessibility
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Backend / Deepgram & MyMemory Status Badge */}
            <div
              role="status"
              aria-live="polite"
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-bold ${theme.badgeBg} ${theme.badgeText}`}
            >
              {(health?.ready ?? health?.deepgram?.ready) ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span>Deepgram &amp; MyMemory Ready</span>
                </>
              ) : health ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-blue-600" aria-hidden="true" />
                  <span>Backend Connected</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4 text-rose-600" aria-hidden="true" />
                  <span>Backend Offline</span>
                </>
              )}
              <button
                type="button"
                onClick={refreshHealth}
                aria-label="Refresh backend connection status"
                className="ml-1 rounded p-1 hover:bg-current/10"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Quick Layout Switch */}
            <button
              type="button"
              onClick={() =>
                setLayoutMode((prev) => (prev === 'split' ? 'stacked' : 'split'))
              }
              aria-label={`Switch to ${layoutMode === 'split' ? 'stacked' : 'split-screen'} layout`}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 ${theme.border} ${theme.elevatedBg} px-3.5 py-2 text-sm font-bold`}
            >
              {layoutMode === 'split' ? (
                <>
                  <Rows2 className="h-4 w-4" aria-hidden="true" />
                  <span>Stacked View</span>
                </>
              ) : (
                <>
                  <Columns2 className="h-4 w-4" aria-hidden="true" />
                  <span>Split View</span>
                </>
              )}
            </button>

            {/* Accessibility Settings Toggle */}
            <button
              type="button"
              onClick={() => setA11yOpen((prev) => !prev)}
              aria-expanded={a11yOpen}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 ${theme.border} ${theme.elevatedBg} px-4 py-2 text-sm font-bold`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>Display &amp; Accessibility</span>
            </button>
          </div>
        </header>

        {/* Expandable Accessibility Controls */}
        <AccessibilityPanel
          theme={theme}
          contrastTheme={contrastTheme}
          onChangeTheme={setContrastTheme}
          layoutMode={layoutMode}
          onChangeLayoutMode={setLayoutMode}
          fontSize={fontSize}
          onChangeFontSize={setFontSize}
          relaxedSpacing={relaxedSpacing}
          onToggleRelaxedSpacing={() => setRelaxedSpacing((v) => !v)}
          showMetadata={showMetadata}
          onToggleShowMetadata={() => setShowMetadata((v) => !v)}
          isOpen={a11yOpen}
          onClose={() => setA11yOpen(false)}
        />

        {/* Control Dock: Mic Capture + Visual Audio Meter + Target Language */}
        <section
          aria-label="Live Microphone and Language Controls"
          className={`rounded-2xl border-2 ${theme.border} ${theme.surfaceBg} p-5 shadow-lg`}
        >
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
            {/* Mic Toggle & Visual Level Meter */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:col-span-5">
              <button
                type="button"
                onClick={isListening || isConnecting ? stopListening : startListening}
                aria-pressed={isListening}
                className={`inline-flex min-h-[60px] min-w-[230px] items-center justify-center gap-3 rounded-2xl px-6 py-3.5 text-lg font-extrabold shadow-md transition ${
                  isListening
                    ? 'bg-rose-600 text-white hover:bg-rose-500'
                    : `${theme.accentBg} ${theme.accentText}`
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="h-6 w-6" aria-hidden="true" />
                    <span>Stop Captions (Alt+M)</span>
                  </>
                ) : isConnecting ? (
                  <>
                    <RefreshCw className="h-6 w-6 animate-spin" aria-hidden="true" />
                    <span>Connecting Mic…</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-6 w-6" aria-hidden="true" />
                    <span>Start Live Captions</span>
                  </>
                )}
              </button>

              {/* Visual Microphone Sound Activity Meter */}
              <div
                aria-label="Visual microphone sound level indicator"
                className={`flex flex-1 flex-col justify-center rounded-xl border ${theme.border} ${theme.elevatedBg} px-4 py-2.5`}
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                    {isListening
                      ? audioLevel > 8
                        ? 'Speech / Sound Detected'
                        : 'Mic Active · Waiting for Sound'
                      : 'Microphone Idle'}
                  </span>
                  <span>{isListening ? `${audioLevel}%` : '—'}</span>
                </div>
                <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-current/15">
                  <div
                    className={`h-full transition-all duration-75 ${
                      audioLevel > 65
                        ? 'bg-amber-400'
                        : audioLevel > 10
                        ? 'bg-emerald-400'
                        : 'bg-sky-400'
                    }`}
                    style={{ width: `${isListening ? Math.max(4, audioLevel) : 0}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Target Language Selection */}
            <div className="space-y-2.5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="target-language-select"
                  className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider"
                >
                  <Globe className="h-4 w-4" aria-hidden="true" />
                  Translate Captions Into:
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  {segments.length > 0 && (
                    <button
                      type="button"
                      onClick={() => retranslateSegments(targetLanguage)}
                      disabled={isRetranslating}
                      className={`inline-flex items-center gap-1.5 rounded-lg border ${theme.border} ${theme.elevatedBg} px-3 py-1 text-xs font-bold`}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isRetranslating ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      {isRetranslating ? 'Re-translating…' : 'Re-translate History'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSpokenPoolOpen((v) => !v)}
                    aria-expanded={spokenPoolOpen}
                    className={`inline-flex items-center gap-1.5 rounded-lg border ${theme.border} ${theme.elevatedBg} px-3 py-1 text-xs font-bold`}
                  >
                    Spoken Language: {primarySpoken === 'multi' ? 'Auto-Detect (Multi)' : primarySpoken}
                  </button>
                </div>
              </div>

              {/* Accessible Quick Language Pills */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
                {TARGET_LANGUAGES.map((lang) => {
                  const selected = targetLanguage === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => handleTargetLanguageChange(lang.code)}
                      aria-pressed={selected}
                      className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border-2 px-2.5 py-1.5 text-center transition ${
                        selected
                          ? `${theme.accentBg} ${theme.accentText} border-transparent shadow`
                          : `${theme.border} ${theme.elevatedBg}`
                      }`}
                    >
                      <span className="text-sm font-extrabold leading-tight">
                        {lang.nativeName}
                      </span>
                      <span className="text-[11px] font-semibold opacity-85">
                        {lang.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Screen-reader & keyboard friendly select mirror */}
              <select
                id="target-language-select"
                value={targetLanguage}
                onChange={(e) => handleTargetLanguageChange(e.target.value)}
                className="sr-only"
              >
                {TARGET_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.nativeName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Spoken Language Auto-Detection Configuration Drawer */}
          {spokenPoolOpen && (
            <div className={`mt-4 rounded-xl border ${theme.border} ${theme.elevatedBg} p-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold">
                    Automatic Spoken Language Detection
                  </h3>
                  <p className={`text-xs ${theme.mutedText}`}>
                    Deepgram Nova-3 automatically detects spoken languages in real time when set to Auto-Detect (Multi), or you can select a specific spoken language hint.
                    {isListening ? ' Changes apply on next stream start.' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="primary-spoken-select" className="text-xs font-bold">
                    Spoken Mode:
                  </label>
                  <select
                    id="primary-spoken-select"
                    value={primarySpoken}
                    onChange={(e) => handlePrimaryChange(e.target.value)}
                    className={`rounded-lg border ${theme.border} ${theme.surfaceBg} px-2.5 py-1.5 text-xs font-bold`}
                  >
                    <option value="multi">Auto-Detect (Multilingual)</option>
                    {SPOKEN_LANGUAGE_CANDIDATES.map((cand) => (
                      <option key={cand.code} value={cand.code}>
                        {cand.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {SPOKEN_LANGUAGE_CANDIDATES.filter((c) => c.code !== primarySpoken).map(
                  (cand) => {
                    const active = altSpoken.includes(cand.code);
                    return (
                      <button
                        key={cand.code}
                        type="button"
                        onClick={() => toggleAlternativeSpoken(cand.code)}
                        aria-pressed={active}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                          active
                            ? `${theme.accentBg} ${theme.accentText} border-transparent`
                            : `${theme.border} ${theme.surfaceBg}`
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {cand.name}
                      </button>
                    );
                  }
                )}
              </div>
            </div>
          )}

          {/* Error Alert */}
          {errorMessage && (
            <div
              role="alert"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-rose-500 bg-rose-950/90 px-4 py-3 text-sm font-semibold text-rose-100"
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 shrink-0 text-rose-300" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="rounded-lg border border-rose-300/50 px-3 py-1 text-xs font-bold hover:bg-rose-900"
              >
                Dismiss
              </button>
            </div>
          )}
        </section>

        {/* Accessible Dual Caption Display */}
        <main id="captions-region">
          <TranscriptPanels
            theme={theme}
            layoutMode={layoutMode}
            fontSize={fontSize}
            relaxedSpacing={relaxedSpacing}
            showMetadata={showMetadata}
            targetLanguage={targetLanguage}
            segments={segments}
            interim={interim}
            isListening={isListening}
            onClear={clearTranscripts}
          />
        </main>

        {/* Keyboard Shortcuts Footer */}
        <footer className={`flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-medium ${theme.mutedText}`}>
          <p>
            Keyboard shortcuts: <kbd className="rounded border border-current/30 px-1.5 py-0.5 font-mono">Alt+M</kbd> Start/Stop Mic ·{' '}
            <kbd className="rounded border border-current/30 px-1.5 py-0.5 font-mono">Alt+L</kbd> Split/Stacked View ·{' '}
            <kbd className="rounded border border-current/30 px-1.5 py-0.5 font-mono">Alt+C</kbd> Clear Captions
          </p>
          <p>Audio stays private: streamed over WebSocket to your Express backend for Deepgram Nova-3 transcription &amp; MyMemory translation.</p>
        </footer>
      </div>
    </div>
  );
}
