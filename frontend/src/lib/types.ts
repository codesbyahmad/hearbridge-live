export type ContrastTheme = 'midnight' | 'amber' | 'daylight' | 'slate';

export type LayoutMode = 'split' | 'stacked';

export type ConnectionState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'error';

export interface TargetLanguageOption {
  code: string;
  name: string;
  nativeName: string;
  rtl: boolean;
  flag: string;
}

export interface SpokenLanguageOption {
  code: string;
  name: string;
}

export interface TranscriptSegment {
  id: string;
  transcript: string;
  translatedText: string;
  detectedLanguage: string;
  targetLanguage: string;
  sameLanguage?: boolean;
  confidence?: number | null;
  translationError?: string | null;
  timestamp: string;
}

export interface InterimCaption {
  id: string;
  transcript: string;
  translatedText: string;
  detectedLanguage: string;
  targetLanguage: string;
}

export interface BackendHealth {
  status: string;
  ready?: boolean;
  deepgram?: {
    ready: boolean;
    apiKeyConfigured: boolean;
  };
  translation?: {
    provider: string;
    ready: boolean;
  };
}
