const config = require('../config');

const MAX_CACHE_ENTRIES = 500;
const MYMEMORY_ENDPOINT = 'https://api.mymemory.translated.net/get';
const GOOGLE_TRANSLATE_ENDPOINT = 'https://translate.googleapis.com/translate_a/single';
const LIBRETRANSLATE_ENDPOINT = 'https://libretranslate.com/translate';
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

function createTranslator({
  fetchFn = global.fetch,
  logger = console,
  myMemoryEmail = process.env.MYMEMORY_EMAIL || config.myMemoryEmail,
} = {}) {
  const cache = new Map();

  function setCache(key, value) {
    if (cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      cache.delete(oldestKey);
    }
    cache.set(key, value);
  }

  async function translateWithMyMemory(chunk, sourceCode, targetCode) {
    const params = new URLSearchParams({
      q: chunk,
      langpair: `${sourceCode}|${targetCode}`,
    });
    if (typeof myMemoryEmail === 'string' && myMemoryEmail.trim()) {
      params.set('de', myMemoryEmail.trim());
    }

    const res = await fetchFn(`${MYMEMORY_ENDPOINT}?${params.toString()}`);
    if (!res.ok) {
      throw new Error(`MyMemory HTTP error: ${res.status}`);
    }
    const data = await res.json();

    if (
      data?.responseStatus !== undefined &&
      Number(data.responseStatus) !== 200
    ) {
      throw new Error(data.responseDetails || `MyMemory error status ${data.responseStatus}`);
    }

    const translated = data?.responseData?.translatedText;
    if (typeof translated !== 'string' || !translated.trim()) {
      throw new Error('MyMemory returned an empty translation.');
    }

    return translated;
  }

  async function translateWithGoogle(chunk, targetCode) {
    const params = new URLSearchParams({
      client: 'gtx',
      sl: 'auto',
      tl: targetCode,
      dt: 't',
      q: chunk,
    });
    const res = await fetchFn(`${GOOGLE_TRANSLATE_ENDPOINT}?${params.toString()}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      },
    });
    if (!res.ok) {
      throw new Error(`Google Translate HTTP error: ${res.status}`);
    }

    const data = await res.json();
    const translated = Array.isArray(data?.[0])
      ? data[0].map((item) => item?.[0] || '').join('')
      : '';
    if (!translated) {
      throw new Error('Google Translate returned an empty translation.');
    }

    return translated;
  }

  async function translateWithLibreTranslate(chunk, sourceCode, targetCode) {
    const res = await fetchFn(LIBRETRANSLATE_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: chunk,
        source: sourceCode || 'auto',
        target: targetCode,
        format: 'text',
      }),
    });
    if (!res.ok) {
      throw new Error(`LibreTranslate HTTP error: ${res.status}`);
    }

    const data = await res.json();
    const translated = data?.translatedText;
    if (typeof translated !== 'string' || !translated.trim()) {
      throw new Error('LibreTranslate returned an empty translation.');
    }

    return translated;
  }

  async function translateChunk(chunk, sourceCode, targetCode) {
    try {
      return {
        translatedText: await translateWithMyMemory(chunk, sourceCode, targetCode),
        usedAutomaticFallback: false,
        translationSucceeded: true,
      };
    } catch (myMemoryError) {
      logger.error(
        '[translator] MyMemory failed; falling back to Google Translate:',
        myMemoryError.message
      );

      try {
        return {
          translatedText: await translateWithGoogle(chunk, targetCode),
          usedAutomaticFallback: true,
          translationSucceeded: true,
        };
      } catch (googleError) {
        logger.error('[translator] Google Translate fallback failed:', googleError.message);
        try {
          return {
            translatedText: await translateWithLibreTranslate(chunk, sourceCode, targetCode),
            usedAutomaticFallback: true,
            translationSucceeded: true,
          };
        } catch (libreTranslateError) {
          logger.error(
            '[translator] LibreTranslate fallback failed:',
            libreTranslateError.message
          );
          return {
            translatedText: chunk,
            usedAutomaticFallback: false,
            translationSucceeded: false,
          };
        }
      }
    }
  }

  async function translateText({ text, targetLanguage, sourceLanguage = '' }) {
    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) {
      return {
        translatedText: '',
        sameLanguage: false,
        detectedSourceLanguage: sourceLanguage || '',
      };
    }

    if (!isSupportedTargetLanguage(targetLanguage)) {
      throw new Error(`Unsupported target language: ${targetLanguage}`);
    }

    if (sourceLanguage && isSameLanguage(sourceLanguage, targetLanguage)) {
      return {
        translatedText: trimmed,
        sameLanguage: true,
        detectedSourceLanguage: sourceLanguage,
      };
    }

    const sourceCode = resolveMyMemorySourceCode(sourceLanguage, targetLanguage);
    const targetCode = normalizeLanguageCode(targetLanguage);
    const cacheKey = `${sourceCode}::${targetLanguage}::${trimmed}`;
    if (cache.has(cacheKey)) {
      return cache.get(cacheKey);
    }

    try {
      const chunks = splitTextForMyMemory(trimmed);
      const translatedChunks = [];
      let usedAutomaticFallback = false;
      let allChunksTranslated = true;
      for (const chunk of chunks) {
        const translation = await translateChunk(chunk, sourceCode, targetCode);
        translatedChunks.push(translation.translatedText);
        usedAutomaticFallback = usedAutomaticFallback || translation.usedAutomaticFallback;
        allChunksTranslated = allChunksTranslated && translation.translationSucceeded;
      }

      const result = {
        translatedText: translatedChunks.join(' '),
        sameLanguage: false,
        detectedSourceLanguage: sourceLanguage || (usedAutomaticFallback ? 'auto' : sourceCode),
      };

      if (allChunksTranslated) setCache(cacheKey, result);
      return result;
    } catch (error) {
      logger.error('[translator] Translation failed:', error.message);
      throw error;
    }
  }

  return {
    translateText,
    clearCache: () => cache.clear(),
  };
}

const defaultTranslator = createTranslator();

module.exports = {
  translateText: defaultTranslator.translateText,
  createTranslator,
  normalizeLanguageCode,
  isSameLanguage,
  isSupportedTargetLanguage,
};
