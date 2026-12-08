'use client';

import React from 'react';
import { Columns2, Rows2, SlidersHorizontal, Type, Eye, Sparkles } from 'lucide-react';
import { CONTRAST_THEMES, ThemePalette } from '@/lib/languages';
import { ContrastTheme, LayoutMode } from '@/lib/types';

interface AccessibilityPanelProps {
  theme: ThemePalette;
  contrastTheme: ContrastTheme;
  onChangeTheme: (t: ContrastTheme) => void;
  layoutMode: LayoutMode;
  onChangeLayoutMode: (m: LayoutMode) => void;
  fontSize: number;
  onChangeFontSize: (size: number) => void;
  relaxedSpacing: boolean;
  onToggleRelaxedSpacing: () => void;
  showMetadata: boolean;
  onToggleShowMetadata: () => void;
  isOpen: boolean;
  onClose: () => void;
}

export function AccessibilityPanel({
  theme,
  contrastTheme,
  onChangeTheme,
  layoutMode,
  onChangeLayoutMode,
  fontSize,
  onChangeFontSize,
  relaxedSpacing,
  onToggleRelaxedSpacing,
  showMetadata,
  onToggleShowMetadata,
  isOpen,
  onClose,
}: AccessibilityPanelProps) {
  if (!isOpen) return null;

  return (
    <section
      aria-label="Accessibility and Display Settings"
      className={`rounded-2xl border-2 ${theme.border} ${theme.surfaceBg} p-5 shadow-xl`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-current/15 pb-4">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
          <h2 className="text-lg font-bold tracking-tight">
            Accessibility &amp; Display Controls
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`rounded-lg border ${theme.border} ${theme.elevatedBg} px-3 py-1.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-400`}
        >
          Done
        </button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {/* Font Size */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label
              htmlFor="caption-font-size"
              className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider"
            >
              <Type className="h-4 w-4" aria-hidden="true" />
              Caption Font Size
            </label>
            <span className={`rounded-md border px-2 py-0.5 text-sm font-bold ${theme.badgeBg} ${theme.badgeText}`}>
              {fontSize}px
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Decrease font size"
              onClick={() => onChangeFontSize(Math.max(20, fontSize - 2))}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 ${theme.border} ${theme.elevatedBg} text-lg font-bold`}
            >
              A-
            </button>
            <input
              id="caption-font-size"
              type="range"
              min={20}
              max={56}
              step={2}
              value={fontSize}
              onChange={(e) => onChangeFontSize(Number(e.target.value))}
              className="h-3 w-full cursor-pointer accent-sky-400"
            />
            <button
              type="button"
              aria-label="Increase font size"
              onClick={() => onChangeFontSize(Math.min(56, fontSize + 2))}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 ${theme.border} ${theme.elevatedBg} text-lg font-bold`}
            >
              A+
            </button>
          </div>
        </div>

        {/* Layout Mode */}
        <div className="space-y-3">
          <span className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider">
            <Columns2 className="h-4 w-4" aria-hidden="true" />
            Caption Layout
          </span>
          <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Caption layout mode">
            <button
              type="button"
              onClick={() => onChangeLayoutMode('split')}
              aria-pressed={layoutMode === 'split'}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-bold transition ${
                layoutMode === 'split'
                  ? `${theme.accentBg} ${theme.accentText} border-transparent`
                  : `${theme.border} ${theme.elevatedBg}`
              }`}
            >
              <Columns2 className="h-4 w-4" aria-hidden="true" />
              Split Screen
            </button>
            <button
              type="button"
              onClick={() => onChangeLayoutMode('stacked')}
              aria-pressed={layoutMode === 'stacked'}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-bold transition ${
                layoutMode === 'stacked'
                  ? `${theme.accentBg} ${theme.accentText} border-transparent`
                  : `${theme.border} ${theme.elevatedBg}`
              }`}
            >
              <Rows2 className="h-4 w-4" aria-hidden="true" />
              Stacked
            </button>
          </div>
        </div>

        {/* Reading Comfort */}
        <div className="space-y-3">
          <span className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Reading Comfort
          </span>
          <div className="flex flex-col gap-2">
            <label className={`flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border ${theme.border} ${theme.elevatedBg} px-3.5 py-2`}>
              <span className="text-sm font-semibold">Relaxed line &amp; letter spacing</span>
              <input
                type="checkbox"
                checked={relaxedSpacing}
                onChange={onToggleRelaxedSpacing}
                className="h-5 w-5 accent-sky-400"
              />
            </label>
            <label className={`flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border ${theme.border} ${theme.elevatedBg} px-3.5 py-2`}>
              <span className="text-sm font-semibold">Show timestamps &amp; language tags</span>
              <input
                type="checkbox"
                checked={showMetadata}
                onChange={onToggleShowMetadata}
                className="h-5 w-5 accent-sky-400"
              />
            </label>
          </div>
        </div>
      </div>

      {/* High-Contrast Themes */}
      <div className="mt-6 space-y-3 border-t border-current/15 pt-5">
        <span className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider">
          <Eye className="h-4 w-4" aria-hidden="true" />
          High-Contrast Color Theme
        </span>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(CONTRAST_THEMES) as ContrastTheme[]).map((key) => {
            const preset = CONTRAST_THEMES[key];
            const active = contrastTheme === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChangeTheme(key)}
                aria-pressed={active}
                className={`flex flex-col items-start rounded-xl border-2 p-3 text-left transition ${
                  active
                    ? `${theme.accentBg} ${theme.accentText} border-transparent ring-2 ring-offset-2`
                    : `${theme.border} ${theme.elevatedBg}`
                }`}
              >
                <span className="text-sm font-bold">{preset.label}</span>
                <span className="mt-0.5 text-xs opacity-85">{preset.description}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
