# Deployment & Multi-Developer Setup Guide

## 1. Local Development (Fresh Windows Machine)

### Prerequisites
- **Node.js**: `v20.x` or `v22+` (verified on `v24.10.0`)
- **npm**: `10+`
- **Git**

### Setup Steps
```powershell
# 1. Clone the repository
git clone https://github.com/ReneshaSagar/whisperrrrrrrrr.git
cd whisperrrrrrrrr

# 2. Install frontend dependencies (.npmrc handles React 19 peer resolution automatically)
npm run setup

# 3. Create your private environment config (NEVER commit .env.local)
Copy-Item .env.example frontend\.env.local
```

### Generate Required Production Security Keys
When deploying beyond local development (`NODE_ENV=production`), `WISPR_TOKEN_ENCRYPTION_KEY` and `AUTH_SECRET` are **mandatory**:

```powershell
# Generate 32-byte AES-256-GCM key:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate AUTH_SECRET:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Start Development Server
```powershell
npm run dev
```

## 2. Production Build & Launch

```powershell
# Typecheck, lint, test, and build
cd frontend
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

### Runtime Notes
- All MCP, OAuth 2.1, crypto, and DB routes explicitly set `export const runtime = 'nodejs'`. Do **not** deploy these routes onto Edge Runtime.
- For cloud hosting behind a reverse proxy or custom domain, set `WISPR_REDIRECT_URI=https://your-domain.com/api/wispr/oauth/callback` and `NEXT_PUBLIC_API_URL=https://your-domain.com` so Wispr Flow OAuth redirects match your public origin.
- For multi-instance horizontal scaling, replace the single-node atomic JSON store in `frontend/lib/db.ts` (`resolveDbPath()`) with a shared PostgreSQL/Prisma instance using the normalized entities already modeled in `Database`.
