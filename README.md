# HearBridge Live

An accessible, real-time voice-to-text transcription and multilingual translation web application built for the hearing-impaired community.

HearBridge Live captures microphone audio directly in the browser using the **MediaRecorder API**, streams WebM/Opus chunks over **WebSockets** to a secure **Express.js** backend, transcribes speech in real time with **automatic spoken language detection** via **Deepgram (`nova-3`, `language: 'multi'`)**, and translates captions live into **Urdu, Hindi, Arabic, German, UK English, and USA English** via the **MyMemory Translation API**.

---

## Key Features

- **Live Audio Capture (`MediaRecorder`)**: Captures `audio/webm;codecs=opus` from the user's microphone with echo cancellation, noise suppression, and a live visual sound-level meter so deaf and hard-of-hearing users can visually confirm microphone activity.
- **Real-Time Speech-to-Text + Auto Language Detection (Deepgram)**: Streams audio chunks over `/ws/stream` to Deepgram Nova-3 with automatic punctuation, smart formatting, interim results, and multilingual auto-detection (`language: 'multi'`).
- **Multilingual Live Translation (MyMemory)**: Translates both live interim captions (debounced) and finalized transcripts via the MyMemory Translation REST API (`ur`, `hi`, `ar`, `de`, `en-GB`, `en-US`), with LRU caching, automatic same-language short-circuiting, and on-demand history re-translation.
- **Accessibility-First Display**:
  - **Split-Screen** or **Stacked View** toggle (`Alt+L`)
  - **Large, scalable typography** (`20px` – `56px`, default `30px`) with relaxed spacing toggle
  - **4 High-Contrast Themes**: Crisp Daylight (default, dark ink on high-contrast light surface), Midnight High-Contrast, Amber on Black, Soft Slate
  - **Automatic RTL layout** (`dir="rtl"`) for Urdu (`اردو`) and Arabic (`العربية`)
  - **Screen-reader live regions** (`aria-live="polite"`), keyboard shortcuts (`Alt+M` mic toggle, `Alt+L` layout toggle, `Alt+C` clear), and one-click `.txt` transcript export.
- **Secure Backend Architecture**: Your `DEEPGRAM_API_KEY` remains strictly on the Express.js backend via `backend/.env` and is never exposed to the browser.

---

## Project Structure

```text
hearbridge-live/
├── backend/
│   ├── src/
│   │   ├── config.js               # Environment & language configuration
│   │   ├── index.js                # Express HTTP + WebSocket (/ws/stream) server
│   │   ├── routes/api.js           # /api/health, /api/languages, /api/translate
│   │   └── services/
│   │       ├── speechStream.js     # Deepgram SDK v5 streaming handler
│   │       └── translator.js       # MyMemory Translation API service + cache
│   ├── test/
│   │   ├── api.test.js             # Express API route tests
│   │   └── translator.test.js      # Translator & Deepgram config tests
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/                    # Next.js App Router (layout, globals, main page)
│   │   ├── components/             # AccessibilityPanel, TranscriptPanels
│   │   ├── hooks/useLiveCaptioning.ts # MediaRecorder + WebSocket + Web Audio meter
│   │   └── lib/                    # Language metadata, high-contrast themes, types
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
├── .agents/mcp_config.json         # Workspace reference template for GitHub MCP
├── docker-compose.yml
└── README.md
```

---

## Prerequisites

- **Node.js** >= 20
- A **Deepgram API Key** ([deepgram.com](https://deepgram.com)) for real-time Nova-3 speech-to-text.
- **MyMemory Translation API** requires **no API key** for standard usage (optional `MYMEMORY_EMAIL` in `backend/.env` increases daily character quota).

---

## Local Setup

### 1. Configure Deepgram & Start the Express Backend

```bash
cd backend
npm install
```

Create `backend/.env` from `backend/.env.example`:

```env
PORT=8080
FRONTEND_ORIGIN=http://localhost:3000
DEEPGRAM_API_KEY=your_deepgram_api_key_here
MYMEMORY_EMAIL=
DEFAULT_PRIMARY_LANGUAGE=en-US
TRANSLATE_INTERIM_RESULTS=true
```

Start the Express + WebSocket backend:

```bash
npm run dev
```

Verify readiness at `http://localhost:8080/api/health`.

### 2. Configure & Start the Next.js Frontend

In a second terminal:

```bash
cd frontend
npm install
```

Review `frontend/.env.local`:

```env
NEXT_PUBLIC_BACKEND_URL=http://localhost:8080
NEXT_PUBLIC_WS_URL=ws://localhost:8080/ws/stream
```

Start the frontend:

```bash
npm run dev
```

Open `http://localhost:3000`, allow microphone access when prompted, choose your target language, and press **Start Live Captions**.

### 3. Run Backend Tests & Frontend Production Check

```bash
# Backend unit & API route tests
cd backend && npm test

# Frontend TypeScript & production build check
cd frontend && npx tsc --noEmit && npm run build
```

---

## GitHub MCP Server Setup

The GitHub MCP server configuration lives in your global Antigravity config (`~/.gemini/config/mcp_config.json`, i.e., `C:\Users\Dell\.gemini\config\mcp_config.json` on Windows), with a sanitized template in `.agents/mcp_config.json`:

```json
{
  "mcpServers": {
    "github": {
      "serverUrl": "https://api.githubcopilot.com/mcp/",
      "headers": {
        "Authorization": "Bearer YOUR_GITHUB_PERSONAL_ACCESS_TOKEN"
      }
    }
  }
}
```

Refresh MCP servers in Antigravity (**Additional Options (`...`) → MCP Servers → Manage MCP Servers**) after updating `mcp_config.json`.

---

## Deployment

> **Architecture Note:** Because real-time audio streaming uses a persistent bidirectional **WebSocket** (`/ws/stream`), deploy the **Express.js backend** to **Google Cloud Run** (or Render/Railway/Fly.io), and deploy the **Next.js frontend** to either **Vercel** or **Google Cloud Run**.

### Option A: Deploy Backend to Google Cloud Run

```bash
cd backend

gcloud run deploy hearbridge-backend \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --timeout 3600 \
  --set-env-vars "FRONTEND_ORIGIN=https://your-frontend-domain.vercel.app,DEEPGRAM_API_KEY=your_deepgram_api_key_here"
```

*(For production on Cloud Run, prefer storing `DEEPGRAM_API_KEY` in Google Secret Manager and mounting it via `--set-secrets`.)*

### Option B: Deploy Frontend to Vercel

1. Import the repository in **Vercel** and set the **Root Directory** to `frontend`.
2. Add Environment Variables in Vercel:
   - `NEXT_PUBLIC_BACKEND_URL=https://hearbridge-backend-xxxx.run.app`
   - `NEXT_PUBLIC_WS_URL=wss://hearbridge-backend-xxxx.run.app/ws/stream`
3. Deploy, then update `FRONTEND_ORIGIN` on the backend to match your Vercel URL.

### Option C: Deploy Frontend to Google Cloud Run (Docker)

```bash
cd frontend

gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/hearbridge-frontend \
  --build-arg NEXT_PUBLIC_BACKEND_URL=https://hearbridge-backend-xxxx.run.app \
  --build-arg NEXT_PUBLIC_WS_URL=wss://hearbridge-backend-xxxx.run.app/ws/stream

gcloud run deploy hearbridge-frontend \
  --image gcr.io/YOUR_PROJECT_ID/hearbridge-frontend \
  --region us-central1 \
  --allow-unauthenticated
```

### Option D: Local Full-Stack Docker Compose

```bash
docker compose up --build
```
