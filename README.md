# TCPC K5 PTA Hub

A full-stack React + TypeScript + **Cloudflare Pages** (Pages Functions) + **Cloudflare D1** (SQLite) web application for managing the **TCPC K5 PTA** event calendar, custom event sign-up forms, transparent PTA finances, and board admin tools.

- **Live URL**: https://tcpc-k5.pages.dev

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite (`src/`)
- **Backend API**: Cloudflare Pages Functions (`functions/api/[[route]].ts`) running Hono (`worker/index.ts`, `worker/auth.ts`, `worker/db.ts`)
- **Database**: Cloudflare D1 SQLite (`tcpc-k5-pta-db`, migrations in `migrations/`)
- **Security**:
  - Public visitors can view the calendar, finances, and submit event sign-ups; parent emails and custom responses are omitted from public API payloads.
  - Admin endpoints (`/api/admin/*`) are protected with HMAC-SHA256 signed session tokens issued via `POST /api/auth/login`.

## Local Development

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Create local `.env` file** (ignored by git):
   ```bash
   cp .env.example .env
   ```

3. **Apply D1 migrations locally**:
   ```bash
   npm run db:migrate:local
   ```

4. **Start the full-stack app locally (React + Pages Functions + local D1)**:
   ```bash
   npm run dev:pages
   ```
   *(Or run `npm run dev` alone for standalone UI development with local browser storage fallback.)*

## Deploying to Cloudflare Pages

1. **Apply any new D1 migrations to remote**:
   ```bash
   npm run db:migrate:remote
   ```

2. **Build & deploy**:
   ```bash
   npm run deploy
   ```

3. **Manage production secrets** (encrypted on Cloudflare Pages, never committed to git):
   ```bash
   npx wrangler pages secret put ADMIN_PASSCODE --project-name=tcpc-k5
   npx wrangler pages secret put SESSION_SECRET --project-name=tcpc-k5
   ```
