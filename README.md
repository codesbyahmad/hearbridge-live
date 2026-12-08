# HearBridge Live

HearBridge Live is a real-time voice-to-text transcription and multilingual translation web app designed for the hearing-impaired community. It combines live captions with an accessible interface that supports adjustable text, high-contrast themes, and multiple viewing layouts.

## Live application

- **Frontend:** [hearbridge-live.vercel.app](https://hearbridge-live.vercel.app)
- **Backend API:** [hearbridge-live.onrender.com](https://hearbridge-live.onrender.com)
- **Backend health:** [hearbridge-live.onrender.com/api/health](https://hearbridge-live.onrender.com/api/health)

## How it works

The browser captures microphone audio with the MediaRecorder API and sends it over a WebSocket to the backend. The backend streams audio to Deepgram for transcription, then translates captions before returning them to the frontend.

```text
Browser microphone
  → Next.js frontend
  → WebSocket (/ws/stream)
  → Express backend
  → Deepgram Nova-3
  → MyMemory translation, with Google Translate fallback
  → Live captions
```

## Technology and services

| Area | Technology |
| --- | --- |
| Frontend | Next.js (React), Tailwind CSS — deployed on Vercel |
| Backend | Node.js, Express, WebSocket (`ws`) — deployed on Render |
| Speech-to-text | Deepgram API, Nova-3 model |
| Translation | MyMemory API, with an automatic fallback to the unofficial Google Translate endpoint |
| Keep-alive | [cron-job.org](https://cron-job.org/) pings the Render backend health endpoint every 14 minutes to help reduce idle sleep on the free tier |

The unofficial translation fallback is not the official Google Cloud Translation API and may have different availability or limits.

## Accessibility features

- Split-screen and stacked transcript views.
- Adjustable font sizes and high-contrast themes.
- Right-to-left layout support for Urdu and Arabic.
- Keyboard shortcuts:
  - `Alt+M` — toggle the microphone.
  - `Alt+L` — switch transcript layout.
  - `Alt+C` — clear transcripts.

## Run locally

### Prerequisites

- Node.js 20 or newer.
- A Deepgram API key for speech-to-text.
- A MyMemory email address is optional; configure it to use MyMemory's higher request allowance.

### 1. Clone the repository

```bash
git clone https://github.com/codesbyahmad/hearbridge-live.git
cd hearbridge-live
```

### 2. Configure and run the backend

Copy `backend/.env.example` to `backend/.env`, then set the values:

```env
DEEPGRAM_API_KEY=your_deepgram_api_key
MYMEMORY_EMAIL=your_email@example.com
PORT=8080
FRONTEND_ORIGIN=http://localhost:3000
DEFAULT_PRIMARY_LANGUAGE=en-US
TRANSLATE_INTERIM_RESULTS=true
```

Install dependencies and start the backend:

```bash
cd backend
npm install
npm run dev
```

The backend API is available at `http://localhost:8080`. Check `http://localhost:8080/api/health` to verify it is running.

### 3. Configure and run the frontend

In another terminal, copy `frontend/.env.example` to `frontend/.env.local`. Set the local backend URLs:

```env
NEXT_PUBLIC_BACKEND_URL=http://localhost:8080
NEXT_PUBLIC_WS_URL=ws://localhost:8080/ws/stream
```

Install dependencies and start Next.js:

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), allow microphone access, choose a target language, and start live captions.

Keep credentials in `backend/.env`; never put `DEEPGRAM_API_KEY` in a `NEXT_PUBLIC_` variable or commit local environment files.

## Deployment

### Frontend — Vercel

The Next.js frontend is deployed on Vercel. Set these environment variables in the Vercel project settings:

```env
NEXT_PUBLIC_BACKEND_URL=https://hearbridge-live.onrender.com
NEXT_PUBLIC_WS_URL=wss://hearbridge-live.onrender.com/ws/stream
```

### Backend — Render

The Express and WebSocket backend is deployed on Render. Configure these backend environment variables in Render:

```env
DEEPGRAM_API_KEY=your_deepgram_api_key
MYMEMORY_EMAIL=your_email@example.com
FRONTEND_ORIGIN=https://hearbridge-live.vercel.app
```

Render provides the `PORT` value to the service. The WebSocket endpoint is `/ws/stream`; use `wss://` for production connections.

### Keep-alive ping

The cron-job.org job is configured to request `https://hearbridge-live.onrender.com/api/health` every 14 minutes. This is intended to reduce idle sleep on Render's free tier; hosting-provider behavior and free-tier limits may change.
