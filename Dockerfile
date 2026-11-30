# ==============================================================================
# Omnipanel AI (ECHOSPHERE) — Production Container Image
# Starts without any .env file or secret keys on port 3000.
# ==============================================================================
FROM node:22-alpine AS base

WORKDIR /app/frontend

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Copy dependency manifests (.npmrc includes legacy-peer-deps=true for React 19 compatibility)
COPY frontend/package.json frontend/package-lock.json frontend/.npmrc ./

# Install exact locked dependencies
RUN npm ci

# Copy application source
COPY frontend/ ./

# Build Next.js production bundle (does not require external API keys)
RUN npm run build

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
