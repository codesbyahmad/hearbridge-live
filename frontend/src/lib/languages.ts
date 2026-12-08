import { ContrastTheme, SpokenLanguageOption, TargetLanguageOption } from './types';

export const TARGET_LANGUAGES: TargetLanguageOption[] = [
  { code: 'en-US', name: 'English (USA)', nativeName: 'English (US)', rtl: false, flag: 'US' },
  { code: 'en-GB', name: 'English (UK)', nativeName: 'English (UK)', rtl: false, flag: 'GB' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', rtl: true, flag: 'PK' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', rtl: false, flag: 'IN' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', rtl: true, flag: 'SA' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', rtl: false, flag: 'DE' },
];

export const SPOKEN_LANGUAGE_CANDIDATES: SpokenLanguageOption[] = [
  { code: 'en-US', name: 'English (US)' },
  { code: 'en-GB', name: 'English (UK)' },
  { code: 'ur-PK', name: 'Urdu (Pakistan)' },
  { code: 'hi-IN', name: 'Hindi (India)' },
  { code: 'ar-SA', name: 'Arabic (Saudi Arabia)' },
  { code: 'de-DE', name: 'German (Germany)' },
  { code: 'es-ES', name: 'Spanish (Spain)' },
  { code: 'fr-FR', name: 'French (France)' },
  { code: 'zh', name: 'Mandarin Chinese' },
  { code: 'ja-JP', name: 'Japanese' },
];

export function getTargetLanguageMeta(code: string): TargetLanguageOption {
  return (
    TARGET_LANGUAGES.find((lang) => lang.code === code) || TARGET_LANGUAGES[0]
  );
}

export function isRtlLanguage(code: string): boolean {
  if (!code) return false;
  const base = code.split('-')[0].toLowerCase();
  return base === 'ur' || base === 'ar' || base === 'he' || base === 'fa';
}

export function formatLanguageLabel(code: string): string {
  if (!code) return 'Auto';
  const targetMatch = TARGET_LANGUAGES.find(
    (l) => l.code.toLowerCase() === code.toLowerCase()
  );
  if (targetMatch) return targetMatch.name;

  const spokenMatch = SPOKEN_LANGUAGE_CANDIDATES.find(
    (l) => l.code.toLowerCase() === code.toLowerCase()
  );
  if (spokenMatch) return spokenMatch.name;

  const base = code.split('-')[0].toLowerCase();
  const baseMatch = TARGET_LANGUAGES.find(
    (l) => l.code.split('-')[0].toLowerCase() === base
  );
  return baseMatch ? `${baseMatch.name} (${code})` : code;
}

export interface ThemePalette {
  id: ContrastTheme;
  label: string;
  description: string;
  pageBg: string;
  surfaceBg: string;
  elevatedBg: string;
  border: string;
  originalText: string;
  translatedText: string;
  mutedText: string;
  accentBg: string;
  accentText: string;
  badgeBg: string;
  badgeText: string;
}

export const CONTRAST_THEMES: Record<ContrastTheme, ThemePalette> = {
  midnight: {
    id: 'midnight',
    label: 'Midnight High-Contrast',
    description: 'Pure white & sky-cyan captions on deep charcoal',
    pageBg: 'bg-[#07090E] text-white',
    surfaceBg: 'bg-[#0F141E]',
    elevatedBg: 'bg-[#171F2E]',
    border: 'border-slate-700',
    originalText: 'text-white',
    translatedText: 'text-sky-300',
    mutedText: 'text-slate-300',
    accentBg: 'bg-sky-500 hover:bg-sky-400',
    accentText: 'text-slate-950',
    badgeBg: 'bg-sky-950 border-sky-500/60',
    badgeText: 'text-sky-200',
  },
  amber: {
    id: 'amber',
    label: 'Amber on Black',
    description: 'Classic high-visibility yellow captions on true black',
    pageBg: 'bg-black text-yellow-300',
    surfaceBg: 'bg-[#080808]',
    elevatedBg: 'bg-[#121212]',
    border: 'border-yellow-500/70',
    originalText: 'text-white',
    translatedText: 'text-yellow-300',
    mutedText: 'text-yellow-100',
    accentBg: 'bg-yellow-400 hover:bg-yellow-300',
    accentText: 'text-black',
    badgeBg: 'bg-yellow-950 border-yellow-400',
    badgeText: 'text-yellow-200',
  },
  daylight: {
    id: 'daylight',
    label: 'Crisp Daylight',
    description: 'Maximum contrast dark ink on bright white',
    pageBg: 'bg-slate-100 text-zinc-950',
    surfaceBg: 'bg-white text-zinc-950',
    elevatedBg: 'bg-slate-100 text-zinc-950',
    border: 'border-slate-300',
    originalText: 'text-zinc-950',
    translatedText: 'text-blue-800',
    mutedText: 'text-slate-700',
    accentBg: 'bg-blue-700 hover:bg-blue-800',
    accentText: 'text-white',
    badgeBg: 'bg-blue-50 border-blue-700',
    badgeText: 'text-blue-950',
  },
  slate: {
    id: 'slate',
    label: 'Soft Slate',
    description: 'Reduced-glare dark mode for long conversations',
    pageBg: 'bg-slate-900 text-slate-50',
    surfaceBg: 'bg-slate-800/90',
    elevatedBg: 'bg-slate-800',
    border: 'border-slate-600',
    originalText: 'text-slate-50',
    translatedText: 'text-emerald-300',
    mutedText: 'text-slate-300',
    accentBg: 'bg-emerald-500 hover:bg-emerald-400',
    accentText: 'text-slate-950',
    badgeBg: 'bg-emerald-950 border-emerald-500/60',
    badgeText: 'text-emerald-200',
  },
};
