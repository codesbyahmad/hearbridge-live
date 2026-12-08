# Production Dockerfile for HearBridge Express.js + WebSocket Backend (Google Cloud Run)
FROM node:20-slim

WORKDIR /app

# Install production dependencies first for better layer caching
COPY package*.json ./
RUN npm ci --omit=dev

# Copy backend source
COPY src ./src

ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

CMD ["node", "src/index.js"]
