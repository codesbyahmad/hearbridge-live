const path = require('path');
const dotenv = require('dotenv');

// Load .env from backend root
const backendRoot = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(backendRoot, '.env') });

const TARGET_LANGUAGES = [
  { code: 'en-US', name: 'English (USA)', nativeName: 'English (US)', rtl: false },
  { code: 'en-GB', name: 'English (UK)', nativeName: 'English (UK)', rtl: false },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', rtl: true },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', rtl: false },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', rtl: true },
  { code: 'de', name: 'German', nativeName: 'Deutsch', rtl: false },
];

const SPOKEN_LANGUAGE_CANDIDATES = [
  { code: 'multi', name: 'Auto-Detect (Multilingual)' },
  { code: 'en-US', name: 'English (US)' },
  { code: 'en-GB', name: 'English (UK)' },
  { code: 'ur', name: 'Urdu' },
  { code: 'hi', name: 'Hindi' },
  { code: 'ar', name: 'Arabic' },
  { code: 'de', name: 'German' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'ja', name: 'Japanese' },
];

function parseOriginList(raw) {
  if (!raw) return ['http://localhost:3000'];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function getDeepgramStatus() {
  const apiKey = (process.env.DEEPGRAM_API_KEY || '').trim();
  return {
    apiKeyConfigured: Boolean(apiKey),
    ready: Boolean(apiKey),
  };
}

const config = {
  port: Number(process.env.PORT) || 8080,
  frontendOrigins: parseOriginList(process.env.FRONTEND_ORIGIN),
  deepgramApiKey: (process.env.DEEPGRAM_API_KEY || '').trim(),
  myMemoryEmail: (process.env.MYMEMORY_EMAIL || '').trim(),
  defaultPrimaryLanguage: process.env.DEFAULT_PRIMARY_LANGUAGE || 'en-US',
  translateInterimResults: process.env.TRANSLATE_INTERIM_RESULTS !== 'false',
  targetLanguages: TARGET_LANGUAGES,
  spokenLanguageCandidates: SPOKEN_LANGUAGE_CANDIDATES,
  getDeepgramStatus,
};

module.exports = config;
