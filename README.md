# TENKIR BINGO — Stage 1 Foundation

This repository is the Stage 1 project foundation only. It does **not** yet implement Telegram authentication, admin authentication, database access, wallets, payments, game logic, or real-time features.

## Required software

- Node.js 22 LTS (or a newer supported LTS release compatible with the selected Next.js version)
- npm (included with Node.js)
- Git
- VS Code or another TypeScript-capable editor
- A Telegram account for later Mini App testing; bot credentials are not needed in Stage 1

## Setup

1. Extract this project folder.
2. Open the `tenkir-bingo-stage1` folder in your terminal.
3. Copy `.env.example` to `.env.local`.
4. Install dependencies:

   ```bash
   npm install
   ```

5. Start the development server:

   ```bash
   npm run dev
   ```

6. Open `http://localhost:3000`.

## Available routes

- `/` — project landing page
- `/home` — player area placeholder
- `/admin/login` — admin login placeholder; it does not authenticate
- `/api/health` — basic application health response

## Scripts

```bash
npm run dev       # Local development
npm run build     # Production build
npm run start     # Run production build
npm run lint      # ESLint
npm run typecheck # TypeScript validation
npm run check     # Lint + TypeScript validation
```

## Environment policy

- Never commit `.env`, `.env.local`, production credentials, bot tokens, or service-role keys.
- `.env.example` contains names and placeholders only.
- Secrets must be configured in the hosting provider's secret/environment settings for staging and production.
- Do not add `NEXT_PUBLIC_` to private secrets.

## Stage 1 scope

Included:
- Next.js App Router foundation
- TypeScript strict mode
- Tailwind CSS v4 setup
- Lucide React icons
- Player/admin route separation starting point
- Shared source folders
- Basic metadata, viewport, and global dark theme
- Health endpoint
- Environment template and quality scripts

Deferred to later stages:
- Prisma and Supabase connection (Stage 2)
- Telegram and admin authentication (Stage 3)
- Financial modules (Stages 4–5)
- Bingo engine (Stages 6–7)
- Complete player/admin interfaces (Stages 8–9)

## Verification note

Dependencies have not been installed and the application has not been built or run in this environment. After `npm install`, run `npm run check` and `npm run build`. Fix any version or toolchain issues before marking Stage 1 complete.
