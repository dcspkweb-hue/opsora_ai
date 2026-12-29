# Opsora AI · by Dream Cyber Security

**The AI operating system for your workforce.** Every team. Every branch. One smart system.

Boilerplate for the Opsora AI platform:
**Next.js 16 + Turbopack + Tailwind CSS v4 + TypeScript + Prisma 7 + PostgreSQL**, in DCS branding (Royal Navy `#28245F`, Golden Orange `#FBAE44`) with a glass UI over the DCS logo.

## What's included
- **Branded glass UI** with a DCS logo backdrop, panels that reveal skeleton → content, and animated charts.
- **Command Centre dashboard** with KPIs, Ora's brief, an attendance chart, a branch share chart, AI alerts and live activity.
- **Ora AI copilot** drawer. It gives rule-based answers by default, or Claude answers when you add an API key.
- **⌘K / Ctrl+K command search**, plus a responsive sidebar and mobile layout.
- **Six module routes:** Shifts, People, Insights, Academy, Connect, Pulse, plus Automations and Settings. Each has a starter screen listing what's built and what's next.
- **Versioned API `/api/v1`**, shared by web and the future mobile app, with auth, roles and validation.
- **Central PostgreSQL schema** for all modules, multi-tenant via `companyId`, plus a demo seed.
- **Auth:** JWT in an httpOnly cookie for web, Bearer token for mobile. `proxy.ts` guards the app pages.

## Module screens (TypeScript UI)

| Route | Module | What works today |
|---|---|---|
| `/dashboard` | Command Centre | KPIs, charts, Ora briefing, ⌘K search |
| `/shifts` | Scheduler | Weekly roster, new-shift modal, assign open shifts, Ora's free-employee suggestion |
| `/people` | HR | Directory, profile drawer, leave approve/reject, documents |
| `/insights` | Analytics | Attendance trend, branch leaderboard, labour cost, overtime heatmap, "Ask Ora" |
| `/academy`, `/academy/[id]` | eLearning | Courses, lesson player, graded quiz, certificate toast |
| `/connect` | News & Communication | Publish posts, acknowledge, comments, read rate by branch |
| `/pulse` | Feedback & Reviews | Feedback, ratings, goals, team sentiment, confidential channel |
| `/automations` | AI agents | When→Then rules, approval queue, agent list |
| `/settings` | Workspace | Company, branches, roles, integrations |

Screens use typed demo data from `src/modules/*/demo.ts`. Each view has a `TODO` showing which Prisma service in `src/modules/*/service.ts` to call instead. Screenshots are in `docs/screenshots/`.

## Quick start

Requires **Node.js 20.9+** and Docker (or your own PostgreSQL).

```bash
npm install                 # also runs `prisma generate`
cp .env.example .env        # set AUTH_SECRET (32+ chars); ANTHROPIC_API_KEY is optional
npm run db:up               # start PostgreSQL in Docker
npm run db:push             # create tables
npm run db:seed             # demo data (⚠️ wipes the database)
npm run dev                 # http://localhost:3000  (Turbopack)
```

Demo logins use the password **`Opsora@123`**: `owner@demo.pk`, `manager@demo.pk`, `employee@demo.pk`.

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | Dev server with Turbopack |
| `npm run build` / `npm start` | Production build (Turbopack) / serve |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | Run unit and data-integrity tests |
| `npm run smoke` | Start a local dev server and smoke-test the login and protected-page flow |
| `npm run db:push` · `db:migrate` · `db:seed` · `db:studio` | Prisma helpers |

## API (v1)
| Method & path | Role | Module |
|---|---|---|
| `GET /api/v1/health` | public | DB health |
| `POST /api/v1/auth/login` · `POST /auth/logout` · `GET /auth/me` | — | Auth |
| `GET/POST /api/v1/shifts` | any / manager | Opsora Shifts |
| `GET/POST /api/v1/employees` | any / manager | Opsora People |
| `GET /api/v1/dashboard` | manager | Opsora Insights |
| `GET /api/v1/courses` | any | Opsora Academy |
| `GET /api/v1/posts` | any | Opsora Connect |
| `GET /api/v1/reviews` | manager | Opsora Pulse |
| `POST /api/v1/ai/chat` | manager | Ora copilot |

The full architecture, folder rules and design tokens are in **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

> **Note for AI coding agents:** this Next.js version has breaking changes. Read `AGENTS.md` and the docs in `node_modules/next/dist/docs/` before changing framework code.

---
Technology. Creativity. Innovation. · © Dream Cyber Security (Private)Pvt Limited

## WhatsApp AI worker

Settings → Integrations → WhatsApp AI lets managers link their WhatsApp by QR code. The AI answers messages (drafts or by itself), follows up, replies to voice notes and missed calls with an ElevenLabs voice, and can pick up calls.

WhatsApp needs one always-on process, separate from the web app (Vercel can't hold the connection):

```bash
npm run whatsapp
```

Run it as its own Railway service (start command `npm run whatsapp`), a VPS or an office PC. Only one runs per database; a second one waits and takes over.

| Variable | Where | Notes |
| --- | --- | --- |
| `DATABASE_URL` | worker | The **same** database as the site people use to link their phone |
| `WHATSAPP_SECRET` | worker only | 32+ random characters; seals the WhatsApp logins. Never on Vercel |
| `ELEVENLABS_API_KEY` | worker | Text to Speech, Speech to Text, and ElevenLabs Agents (read + write) for live calls |
| `EASYVOICE_API_KEY`, `EASYVOICE_VOICE` | worker, optional | EasyVoice (easyvoice.ae) speaks the AI's voice messages first; ElevenLabs is the fallback. A free key allows only the `nova` voice and 5,000 characters a day |
| `GROQ_API_KEY` / `OPENROUTER_API_KEY` | worker | Free models write the replies |
| `ELEVENLABS_CALL_LLM`, `ELEVENLABS_CALL_LANGUAGE` | worker, optional | Defaults `gemini-2.5-flash`, `en` |

**Railway setup:** the existing Railway service runs the worker next to the website as soon as `WHATSAPP_SECRET` is set on it (`npm start` starts both, and restarts the worker if it stops). Set `WHATSAPP_DATABASE_URL` to the database of the site people link their phone on, if that is not this service's own `DATABASE_URL`. A separate service whose name contains "whatsapp" (or `WHATSAPP_WORKER=only`) runs only the worker. Its first log lines show the database host and which keys it found.
