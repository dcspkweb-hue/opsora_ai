# Opsora AI — Architecture

**Stack:** Next.js 16 (App Router, Turbopack) · React 19 · TypeScript · Tailwind CSS v4 · Prisma 7 · PostgreSQL
**Brand:** DCS Royal Navy `#28245F` + Golden Orange `#FBAE44`, glass UI over the DCS logo backdrop.

## 1. Big picture

```
 ┌──────────────────────┐   ┌──────────────────────┐   ┌──────────────────────┐
 │  Web app (Next.js)   │   │ Android / iOS (Expo) │   │  Integrations        │
 │  owners, HR, managers│   │  phase 2             │   │  biometric, WhatsApp │
 └──────────┬───────────┘   └──────────┬───────────┘   └──────────┬───────────┘
            │ cookie session            │ Bearer token              │ API key (later)
            ▼                           ▼                           ▼
 ┌────────────────────────────────────────────────────────────────────────────┐
 │  Opsora API  —  Next.js Route Handlers under /api/v1/*                     │
 │  route() wrapper: auth · role check · zod validation · JSON errors         │
 └───────────────┬────────────────────────────────────────────────┬───────────┘
                 ▼                                                ▼
 ┌───────────────────────────────┐                  ┌──────────────────────────┐
 │ Module services (src/modules) │ ───────────────▶ │ Ora AI service           │
 │ shifts · people · insights ·  │                  │ rules → Claude (optional)│
 │ academy · connect · pulse     │                  └──────────────────────────┘
 └───────────────┬───────────────┘
                 ▼
 ┌────────────────────────────────────────────────────────────────────────────┐
 │  Central PostgreSQL (Prisma 7)  —  every table has companyId (multi-tenant)│
 └────────────────────────────────────────────────────────────────────────────┘
```

**One database, one API.** The web app's server components call module services directly. Every other client (mobile, integrations, the browser's own fetches) goes through `/api/v1`. Business rules live **once**, in `src/modules/*`.

## 2. Folder structure

```
opsora-ai/
├─ prisma/
│  ├─ schema.prisma          Central DB schema: all 6 modules + AI log
│  └─ seed.ts                Demo company (wipes the DB!)
├─ prisma.config.ts          Prisma 7 config (DB URL, seed command)
├─ docker-compose.yml        Local PostgreSQL 16
├─ public/brand/             DCS logo
├─ docs/ARCHITECTURE.md      This file
└─ src/
   ├─ app/                              ROUTES ONLY (thin)
   │  ├─ layout.tsx                     fonts, metadata, <BrandBackground/>
   │  ├─ globals.css                    design tokens (@theme), glass utilities, animations
   │  ├─ icon.png, apple-icon.png       favicon from the DCS logo
   │  ├─ (auth)/login/                  branded sign-in
   │  ├─ (app)/layout.tsx               glass AppShell (sidebar, search, Ora)
   │  ├─ (app)/loading.tsx              glass skeleton while pages stream
   │  ├─ (app)/dashboard/               Command Centre
   │  ├─ (app)/shifts|people|insights|academy|connect|pulse/
   │  ├─ (app)/automations|settings/
   │  └─ api/v1/                        versioned REST API (web + mobile)
   │     ├─ health · auth/login · auth/logout · auth/me
   │     ├─ shifts · employees · dashboard · courses · posts · reviews
   │     └─ ai/chat
   ├─ modules/                          DOMAIN LOGIC — one folder per module
   │  ├─ shifts/service.ts              Opsora Shifts   (Scheduler & Attendance)
   │  ├─ people/service.ts              Opsora People   (HR)
   │  ├─ insights/{service,types}.ts    Opsora Insights (Analytics)
   │  ├─ academy/service.ts             Opsora Academy  (eLearning)
   │  ├─ connect/service.ts             Opsora Connect  (News & Comms)
   │  ├─ pulse/service.ts               Opsora Pulse    (Feedback & Reviews)
   │  └─ ai/service.ts                  Ora copilot
   ├─ server/                           SERVER-ONLY infrastructure
   │  ├─ db.ts                          Prisma client (pg adapter, singleton)
   │  ├─ http.ts                        route() wrapper + error handling
   │  └─ auth/{session,service}.ts      JWT sessions (jose), login, roles
   ├─ components/
   │  ├─ brand/                         Logo, BrandBackground (logo watermark)
   │  ├─ ui/                            GlassCard (skeleton → reveal), Button, Badge, Segmented, CountUp
   │  ├─ charts/                        HatchedArea, OverviewLine, RoseShare, CoverageBars (SVG, animated)
   │  ├─ layout/                        AppShell, Sidebar, CommandSearch (⌘K), UserChip, ModuleOverview
   │  ├─ dashboard/                     CommandCentre
   │  └─ ai/                            OraPanel (copilot drawer)
   ├─ config/                           brand.ts · navigation.ts · modulePages.ts
   ├─ lib/utils.ts                      cn(), formatters (PKR, Asia/Karachi)
   ├─ generated/prisma/                 (generated — not committed)
   └─ proxy.ts                          redirects signed-out users to /login
```

### Rules of the road
1. **`app/` stays thin.** Pages and route handlers parse input and call a module service. No queries in pages.
2. **Every query takes `companyId`** from the session. Never from the request body.
3. **`server/` and `modules/` import `server-only`,** so they can never leak into client bundles.
4. **New module = new folder** in `src/modules/<name>` + routes in `app/api/v1/<name>` + a page in `app/(app)/<name>`.
5. **Brand values come from `config/brand.ts` and the `@theme` tokens.** No hard-coded hex colours in components.
6. Add an API route? Use `route(fn, { minRole })`. It handles auth, roles and errors for you.

## 3. Auth & security
- Login (`POST /api/v1/auth/login`) checks bcrypt hashes and issues an **HS256 JWT** (7 days) signed with `AUTH_SECRET`.
  - Web: stored as an **httpOnly, SameSite=Lax** cookie (`opsora_session`).
  - Mobile: use the returned `token` as `Authorization: Bearer …`.
- `src/proxy.ts` does a fast cookie check on app pages. The **real check** happens in `route()` and server code (signature + role).
- Roles: `OWNER › ADMIN › MANAGER › EMPLOYEE`. Example: `/api/v1/dashboard` and `/api/v1/ai/chat` need `MANAGER`.
- Next steps from the proposal: 2FA/OTP, audit log table, rate limiting on login, CSRF token for cookie POSTs, field-level permissions.

## 4. Rendering model (Next.js 16)
- `cacheComponents` and `partialPrefetching` are **on** (create-next-app defaults).
- Static shells render instantly. Personal data (e.g. `UserChip`) streams in inside `<Suspense>`.
- API `GET` handlers read the request (cookies/headers), so they run at request time.
- Turbopack is the default bundler for `dev` and `build`. Tailwind v4 runs through `@tailwindcss/turbopack`.

## 5. Design system (the reference-video look)
| Token / utility | What it is |
|---|---|
| `navy-50…950`, `gold-50…700` | Brand scales (`navy-700` = #28245F, `gold-400` = #FBAE44) |
| `glass` | Frosted panel: white 11%→4% gradient, 1px light border, 28px backdrop blur |
| `glass-strong` | Brighter glass for nested tiles, buttons and pills |
| `glass-inset` | Dark recessed fields (inputs, table rows) |
| `skeleton` | Shimmer used before content reveals |
| `animate-reveal` | Fade + rise + un-blur entrance (staggered with `animationDelay`) |
| `animate-draw` | SVG line drawing |
| `text-gradient-gold` | Gold gradient text (wordmark "AI") |

`<GlassCard delay={…}>` shows an empty glass skeleton first, then reveals its content: the same sequence as the video. Charts animate on mount (hatched area sweeps left→right, line draws, rose sectors pop, bars rise). `prefers-reduced-motion` turns all of it off.

## 6. Roadmap hooks (where the next work goes)
| Proposal phase | Where in code |
|---|---|
| Real dashboard numbers | `modules/insights/service.ts` (replace demo data with Prisma queries) |
| GPS / selfie clock-in | `modules/shifts` + `api/v1/attendance/*` |
| Payroll & compliance (EOBI, PESSI/SESSI, WHT) | new `modules/payroll` with rate tables in the DB |
| Ora agents & automations | `modules/ai` + a jobs queue (e.g. Inngest / BullMQ) |
| Mobile app | new Expo repo/app calling `/api/v1` with Bearer tokens |
| Urdu UI | `next-intl` + RTL variants of the glass components |
