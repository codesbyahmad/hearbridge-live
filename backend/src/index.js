const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { WebSocketServer } = require('ws');
const config = require('./config');
const { createTranslator } = require('./services/translator');
const { attachSpeechStreamHandler } = require('./services/speechStream');
const { createApiRouter } = require('./routes/api');

const app = express();
const translator = createTranslator();

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || config.frontendOrigins.includes('*') || config.frontendOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

app.get('/', (_req, res) => {
  res.json({
    name: 'HearBridge Live Backend',
    sttProvider: 'deepgram',
    translationProvider: 'mymemory',
    endpoints: {
      health: '/api/health',
      languages: '/api/languages',
      translate: '/api/translate',
      websocket: '/ws/stream',
    },
  });
});

app.use('/api', createApiRouter(translator));

const server = http.createServer(app);

const wss = new WebSocketServer({
  server,
  path: '/ws/stream',
  maxPayload: 2 * 1024 * 1024,
});

wss.on('connection', (ws) => {
  attachSpeechStreamHandler(ws, translator);
});

if (require.main === module) {
  server.listen(config.port, () => {
    const dg = config.getDeepgramStatus();
    console.log(`[hearbridge-backend] Listening on port ${config.port}`);
    console.log(
      `[hearbridge-backend] Allowed origins: ${config.frontendOrigins.join(', ')}`
    );
    console.log(
      `[hearbridge-backend] Deepgram API key configured: ${dg.ready} | Translation: MyMemory`
    );
  });
}

module.exports = { app, server, wss };
