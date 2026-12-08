const test = require('node:test');
const assert = require('node:assert/strict');
const {
  translateText,
  createTranslator,
  normalizeLanguageCode,
  isSameLanguage,
  isSupportedTargetLanguage,
} = require('../src/services/translator');
const {
  buildDeepgramConnectOptions,
  createSpeechStream,
} = require('../src/services/speechStream');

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

test('translator falls back to Google Translate when MyMemory returns 429', async () => {
  const urls = [];
  const translator = createTranslator({
    myMemoryEmail: 'translator@example.com',
    logger: { error() {} },
    fetchFn: async (url) => {
      urls.push(new URL(url));
      if (urls.length === 1) {
        return { ok: false, status: 429 };
      }

      return {
        ok: true,
        async json() {
          return [[['مرحبا', 'Hello', null, null], [' عالم', 'world', null, null]], null, 'en'];
        },
      };
    },
  });

  const result = await translator.translateText({
    text: 'Hello world',
    targetLanguage: 'ur',
  });

  assert.equal(urls.length, 2);
  assert.equal(urls[0].searchParams.get('de'), 'translator@example.com');
  assert.equal(urls[1].hostname, 'translate.googleapis.com');
  assert.equal(urls[1].searchParams.get('sl'), 'auto');
  assert.equal(urls[1].searchParams.get('tl'), 'ur');
  assert.deepEqual(result, {
    translatedText: 'مرحبا عالم',
    detectedSourceLanguage: 'auto',
    sameLanguage: false,
  });
  assert.equal(typeof translateText, 'function');
});

test('translator reports an error if both translation providers fail', async () => {
  let callCount = 0;
  const translator = createTranslator({
    logger: { error() {} },
    fetchFn: async () => {
      callCount += 1;
      if (callCount === 1) {
        throw new Error('MyMemory unavailable');
      }
      return { ok: false, status: 503 };
    },
  });

  await assert.rejects(
    translator.translateText({ text: 'Hello', targetLanguage: 'ur' }),
    /Translation failed with MyMemory .*Google Translate/
  );
  assert.equal(callCount, 2);
});

test('buildDeepgramConnectOptions enables Nova-3 multi-language detection', () => {
  const opts = buildDeepgramConnectOptions({ primaryLanguage: 'multi' });
  assert.equal(opts.model, 'nova-3');
  assert.equal(opts.language, 'multi');
  assert.equal(opts.interim_results, true);
  assert.equal(opts.encoding, undefined);
  assert.equal(opts.sample_rate, undefined);
});

test('createSpeechStream calls connect(), waitForOpen(), then sendMedia() with raw Buffer', async () => {
  const calls = [];
  let opened = false;
  const listeners = {};

  const mockConnection = {
    get readyState() {
      return opened ? 1 : 0;
    },
    on(event, fn) {
      listeners[event] = fn;
    },
    connect() {
      calls.push('connect');
    },
    async waitForOpen() {
      calls.push('waitForOpen');
      opened = true;
      if (listeners.open) listeners.open();
    },
    sendMedia(buf) {
      calls.push(['sendMedia', Buffer.isBuffer(buf), buf.toString('hex')]);
    },
    sendCloseStream() {
      calls.push('sendCloseStream');
    },
    close() {
      calls.push('close');
    },
  };

  const mockDeepgram = {
    listen: {
      v1: {
        async connect(opts) {
          calls.push(['v1.connect', opts.Authorization, opts.model, opts.language]);
          return mockConnection;
        },
      },
    },
  };

  const session = await createSpeechStream({
    apiKey: 'dg_test_key',
    connectOptions: buildDeepgramConnectOptions({ primaryLanguage: 'multi' }),
    deepgramClient: mockDeepgram,
    logger: { log() {}, error() {} },
  });

  const sampleChunk = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);
  session.sendAudio(sampleChunk);
  session.close();

  assert.deepEqual(calls[0], ['v1.connect', 'Token dg_test_key', 'nova-3', 'multi']);
  assert.equal(calls[1], 'connect');
  assert.equal(calls[2], 'waitForOpen');
  assert.deepEqual(calls[3], ['sendMedia', true, '1a45dfa3']);
  assert.equal(calls[4], 'sendCloseStream');
  assert.equal(calls[5], 'close');
});
