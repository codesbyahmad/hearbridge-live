const test = require('node:test');
const assert = require('node:assert/strict');
const { createApiRouter } = require('../src/routes/api');
const { createTranslator } = require('../src/services/translator');

function invokeRoute(router, method, urlPath, body = {}) {
  return new Promise((resolve, reject) => {
    const req = {
      method: method.toUpperCase(),
      url: urlPath,
      body,
      headers: {},
    };

    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        resolve({ statusCode: this.statusCode, body: payload });
      },
    };

    router.handle(req, res, (err) => {
      if (err) reject(err);
      else reject(new Error(`Route ${method} ${urlPath} not matched`));
    });
  });
}

test('GET /health returns ready flag and Deepgram + MyMemory metadata', async () => {
  const router = createApiRouter(createTranslator());
  const res = await invokeRoute(router, 'GET', '/health');

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'ok');
  assert.equal(res.body.service, 'hearbridge-backend');
  assert.equal(typeof res.body.ready, 'boolean');
  assert.equal(typeof res.body.deepgram.ready, 'boolean');
  assert.equal(res.body.translation.provider, 'mymemory');
  assert.equal(res.body.targetLanguagesCount, 6);
});

test('GET /languages returns all 6 required target languages', async () => {
  const router = createApiRouter(createTranslator());
  const res = await invokeRoute(router, 'GET', '/languages');

  assert.equal(res.statusCode, 200);
  const codes = res.body.targetLanguages.map((l) => l.code);
  assert.deepEqual(codes.sort(), ['ar', 'de', 'en-GB', 'en-US', 'hi', 'ur']);
});

test('POST /translate rejects empty text with 400', async () => {
  const router = createApiRouter(createTranslator());
  const res = await invokeRoute(router, 'POST', '/translate', {
    text: '   ',
    targetLanguage: 'ur',
  });

  assert.equal(res.statusCode, 400);
});

test('POST /translate rejects unsupported targetLanguage with 400', async () => {
  const router = createApiRouter(createTranslator());
  const res = await invokeRoute(router, 'POST', '/translate', {
    text: 'Hello',
    targetLanguage: 'xx',
  });

  assert.equal(res.statusCode, 400);
});
