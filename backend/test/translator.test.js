const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createTranslator,
  normalizeLanguageCode,
  isSameLanguage,
  isSupportedTargetLanguage,
} = require('../src/services/translator');
const { buildDeepgramConnectOptions } = require('../src/services/speechStream');

test('normalizeLanguageCode normalizes BCP-47 tags', () => {
  assert.equal(normalizeLanguageCode('en-US'), 'en');
  assert.equal(normalizeLanguageCode('en_GB'), 'en');
  assert.equal(normalizeLanguageCode('ur-PK'), 'ur');
  assert.equal(normalizeLanguageCode('ar'), 'ar');
  assert.equal(normalizeLanguageCode(''), '');
});

test('isSameLanguage detects equivalent base languages', () => {
  assert.equal(isSameLanguage('en-US', 'en-GB'), true);
  assert.equal(isSameLanguage('ur-PK', 'ur'), true);
  assert.equal(isSameLanguage('en-US', 'de'), false);
  assert.equal(isSameLanguage('', 'ur'), false);
});

test('isSupportedTargetLanguage includes all required target languages', () => {
  for (const code of ['ur', 'hi', 'ar', 'de', 'en-GB', 'en-US']) {
    assert.equal(isSupportedTargetLanguage(code), true, `Expected ${code} to be supported`);
  }
  assert.equal(isSupportedTargetLanguage('xx-INVALID'), false);
});

test('translator skips MyMemory API when source and target share base language', async () => {
  let called = false;
  const mockFetch = async () => {
    called = true;
    throw new Error('should not call fetch');
  };

  const translator = createTranslator({ fetchFn: mockFetch });
  const result = await translator.translateText({
    text: 'Hello everyone',
    sourceLanguage: 'en-US',
    targetLanguage: 'en-GB',
  });

  assert.equal(called, false);
  assert.equal(result.sameLanguage, true);
  assert.equal(result.translatedText, 'Hello everyone');
});

test('translator calls MyMemory and caches repeated translations', async () => {
  let callCount = 0;
  const mockFetch = async (url) => {
    callCount += 1;
    assert.ok(url.includes('api.mymemory.translated.net/get'));
    assert.ok(url.includes('langpair=en%7Cur'));
    return {
      ok: true,
      async json() {
        return {
          responseStatus: 200,
          responseData: { translatedText: 'خوش آمدید' },
        };
      },
    };
  };

  const translator = createTranslator({ fetchFn: mockFetch });
  const first = await translator.translateText({
    text: 'Welcome',
    targetLanguage: 'ur',
    sourceLanguage: 'en-US',
  });
  const second = await translator.translateText({
    text: 'Welcome',
    targetLanguage: 'ur',
    sourceLanguage: 'en-US',
  });

  assert.equal(callCount, 1);
  assert.equal(first.translatedText, 'خوش آمدید');
  assert.equal(second.translatedText, 'خوش آمدید');
});

test('buildDeepgramConnectOptions enables Nova-3 multi-language detection', () => {
  const opts = buildDeepgramConnectOptions({ primaryLanguage: 'multi' });
  assert.equal(opts.model, 'nova-3');
  assert.equal(opts.language, 'multi');
  assert.equal(opts.interim_results, true);
});
