const express = require('express');
const config = require('../config');
const { isSupportedTargetLanguage } = require('../services/translator');

function createApiRouter(translator) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    const deepgram = config.getDeepgramStatus();
    res.json({
      status: 'ok',
      service: 'hearbridge-backend',
      uptimeSeconds: Math.round(process.uptime()),
      ready: deepgram.ready,
      deepgram: {
        ready: deepgram.ready,
        apiKeyConfigured: deepgram.apiKeyConfigured,
      },
      translation: {
        provider: 'mymemory',
        ready: true,
      },
      targetLanguagesCount: config.targetLanguages.length,
    });
  });

  router.get('/languages', (_req, res) => {
    res.json({
      targetLanguages: config.targetLanguages,
      spokenLanguageCandidates: config.spokenLanguageCandidates,
      defaults: {
        primaryLanguage: config.defaultPrimaryLanguage,
      },
    });
  });

  router.post('/translate', async (req, res) => {
    const { text, targetLanguage, sourceLanguage } = req.body || {};

    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Field "text" must be a non-empty string.' });
    }

    if (!targetLanguage || !isSupportedTargetLanguage(targetLanguage)) {
      return res.status(400).json({
        error: `Unsupported "targetLanguage". Supported codes: ${config.targetLanguages
          .map((l) => l.code)
          .join(', ')}`,
      });
    }

    try {
      const result = await translator.translateText({
        text,
        targetLanguage,
        sourceLanguage,
      });
      return res.json(result);
    } catch (error) {
      return res.status(502).json({
        error: error.message || 'Translation request failed.',
      });
    }
  });

  return router;
}

module.exports = { createApiRouter };
