const config = require('../config');

const MAX_CACHE_ENTRIES = 500;
const MYMEMORY_ENDPOINT = 'https://api.mymemory.translated.net/get';
const MAX_CHUNK_CHARS = 450;

/**
 * Extract lowercase ISO-639 base language code from a BCP-47 tag.
 * Example: "en-US" -> "en", "ur_PK" -> "ur".
 */
function normalizeLanguageCode(code) {
  if (!code || typeof code !== 'string') return '';
  return code.trim().replace(/_/g, '-').split('-')[0].toLowerCase();
}

/**
 * Returns true if source and target refer to the same base language
 * (e.g. "en-US" and "en-GB", or "ur-PK" and "ur").
 */
function isSameLanguage(sourceCode, targetCode) {
  const baseSource = normalizeLanguageCode(sourceCode);
  const baseTarget = normalizeLanguageCode(targetCode);
  return Boolean(baseSource && baseTarget && baseSource === baseTarget);
}

function isSupportedTargetLanguage(targetCode) {
  return config.targetLanguages.some((lang) => lang.code === targetCode);
}

function resolveMyMemorySourceCode(sourceLanguage, targetLanguage) {
  const cleaned = typeof sourceLanguage === 'string' ? sourceLanguage.trim() : '';
  if (cleaned && cleaned.toLowerCase() !== 'multi' && cleaned.toLowerCase() !== 'auto') {
    return normalizeLanguageCode(cleaned);
  }
  const defaultBase = normalizeLanguageCode(config.defaultPrimaryLanguage) || 'en';
  if (defaultBase === normalizeLanguageCode(targetLanguage)) {
    return defaultBase === 'en' ? 'ur' : 'en';
  }
  return defaultBase;
}

function splitTextForMyMemory(text, maxChars = MAX_CHUNK_CHARS) {
  if (text.length <= maxChars) return [text];
  const chunks = [];
  let remaining = text;
  while (remaining.length > maxChars) {
    let splitIdx = remaining.lastIndexOf(' ', maxChars);
    if (splitIdx <= 0) splitIdx = maxChars;
    chunks.push(remaining.slice(0, splitIdx).trim());
    remaining = remaining.slice(splitIdx).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

function createTranslator({ fetchFn = global.fetch, logger = console } = {}) {
  const cache = new Map();

  function setCache(key, value) {
    if (cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      cache.delete(oldestKey);
    }
    cache.set(key, value);
  }

  async function translateChunk(chunk, sourceCode, targetCode) {
    const params = new URLSearchParams({
      q: chunk,
      langpair: `${sourceCode}|${targetCode}`,
    });
    if (config.myMemoryEmail) {
      params.set('de', config.myMemoryEmail);
    }

    const res = await fetchFn(`${MYMEMORY_ENDPOINT}?${params.toString()}`);
    if (!res.ok) {
      throw new Error(`MyMemory HTTP error: ${res.status}`);
    }
    const data = await res.json();

    if (data?.responseStatus && Number(data.responseStatus) !== 200) {
      throw new Error(data.responseDetails || `MyMemory error status ${data.responseStatus}`);
    }

    const translated = data?.responseData?.translatedText;
    return typeof translated === 'string' && translated.length > 0 ? translated : chunk;
  }

  async function translateText({ text, targetLanguage, sourceLanguage = '' }) {
    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) {
      return {
        translatedText: '',
        detectedSourceLanguage: sourceLanguage || '',
        targetLanguage,
        sameLanguage: false,
      };
    }

    if (!isSupportedTargetLanguage(targetLanguage)) {
      throw new Error(`Unsupported target language: ${targetLanguage}`);
    }

    if (sourceLanguage && isSameLanguage(sourceLanguage, targetLanguage)) {
      return {
        translatedText: trimmed,
        detectedSourceLanguage: sourceLanguage,
        targetLanguage,
        sameLanguage: true,
      };
    }

    const sourceCode = resolveMyMemorySourceCode(sourceLanguage, targetLanguage);
    const cacheKey = `${sourceCode}::${targetLanguage}::${trimmed}`;
    if (cache.has(cacheKey)) {
      return cache.get(cacheKey);
    }

    try {
      const chunks = splitTextForMyMemory(trimmed);
      const translatedChunks = [];
      for (const chunk of chunks) {
        translatedChunks.push(await translateChunk(chunk, sourceCode, targetLanguage));
      }

      const result = {
        translatedText: translatedChunks.join(' '),
        detectedSourceLanguage: sourceLanguage || sourceCode,
        targetLanguage,
        sameLanguage: false,
      };

      setCache(cacheKey, result);
      return result;
    } catch (error) {
      logger.error('[translator] MyMemory translation error:', error.message);
      throw error;
    }
  }

  return {
    translateText,
    clearCache: () => cache.clear(),
  };
}

module.exports = {
  createTranslator,
  normalizeLanguageCode,
  isSameLanguage,
  isSupportedTargetLanguage,
};
