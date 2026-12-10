# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

where2go — a platform to monitor live occupancy of cafes.

## Role

Act as a design engineer: own both the visual result and the implementation. Treat spacing, type, radius, color, and state fidelity as correctness, not polish — UI that works but drifts from the design system is not done. Verify UI work visually in a browser (desktop and mobile widths) before reporting it complete.

## Working rules

1. Every session: invoke the `caveman` skill at level full (`/caveman`) before anything else.
2. Figma design work goes in this file: https://www.figma.com/design/2wVpZCw1qbNRCSDBYoy4Qy/Where2Go?node-id=0-1&p=f&t=4875oQgAp0BGS4VE-0
3. Challenge the owner's ideas. If one is too much or over-engineered, say so bluntly, with data or a reason, and suggest the simpler option.
4. All coding work follows the `ponytail` skill (full level): the smallest complete change.
5. Architecture: keep the project as lightweight and secure as possible. Prefer no new dependency, no new service, and no new layer. Never trade away validation, auth, or keeping secrets out of responses.

## Design system

`DESIGN.md` is the source of truth for all UI. Read it before building or changing any interface.

- Tokens live in its YAML front matter (`colors`, `typography`, `rounded`, `spacing`, `components`). Map them once into the stack's theme layer (CSS variables / Tailwind theme / equivalent) and consume them from there — never inline hex values or ad-hoc px values in components.
- Build components from the `components:` entries by key (e.g. `button-primary`, `occupancy-row`, `nav-pill-group`); state variants (`-active`, `-disabled`, `-focused`) are separate entries.
- Follow its "Do's and Don'ts", "Responsive Behavior", and "Iteration Guide" sections. Rules that are easy to violate:
  - Primary actions are near-black (`colors.primary`), never accent or badge colors.
  - Inter only. Display type (wordmark, seat numerals, page h1) is weight 600 with negative letter-spacing.
  - No dark surfaces; only pressed controls fill with `primary`. Neutrals, radii, shadow, and the light footer follow the Airbnb analysis from getdesign.md; the near-black primary is kept on purpose (no coral).
  - No hover styling beyond what is specified; default and active/pressed states only.
- When a needed token or component is missing, propose an addition to `DESIGN.md` using its existing naming and reuse existing tokens rather than inventing one-off values in code. Touch targets are 44px minimum; occupancy is never colour-coded (numbers and words only).

## Commands

- `npm run dev` — Next.js dev server on http://localhost:3000 (`/` finder, `/kafe/<id>` cafe detail, `/merchant` staff screen, `/admin` owner's cafe log). It uses local D1/R2/rate-limit bindings from `wrangler.jsonc` (state in `.wrangler/`). `.claude/launch.json` defines it as `where2go` for the preview tool.
- `npm run db:migrate` — apply `migrations/` to local D1. Run once on a fresh checkout, before `npm run seed`.
- `npm test` — unit tests (`tsx --test`). Single test: `npx tsx --test --test-name-pattern "<name>" lib/occupancy.test.ts`.
- `npm run typecheck` — `tsc --noEmit`.
- `npm run seed` — replace the demo cafes (`demo = 1`) in local D1 and write fresh cafe codes to `data/demo-codes.txt` (gitignored). `-- --remote` targets the deployed database. Cafes logged through `/admin` are never touched.
- `npm run build` — Next production build. `npm run preview` builds for Workers and runs it locally on wrangler (admin returns 403 there, as in production without Access). `npm run deploy` builds and deploys to Cloudflare.
- `npm run cf-typegen` — regenerate `cloudflare-env.d.ts` after changing bindings in `wrangler.jsonc`.
- Never run `npm run build`/`preview` while `npm run dev` is running: they share `.next/`.

Toolchain constraints found the hard way: TypeScript must stay on 5.x (Next 15 rejects TypeScript 7), the Next config is `next.config.mjs` (not `.ts`), and `npm install-scripts approve` is needed for `workerd` and `esbuild` (their postinstall fetches native binaries).

## Architecture

Next.js App Router on Cloudflare Workers via `@opennextjs/cloudflare`, with D1 (SQLite) for data, R2 for photos, and a Workers rate-limit binding for merchant logins. `PRODUCT.md` holds product truth; read it before changing behavior.

- `lib/occupancy.ts` — all pure domain logic shared by server and client: free tables as the headline number with free seats as an estimate derived from free table sizes, party fit rule, opening hours (WIB), stale threshold, occupancy levels, formatting (Indonesian), and `rankCafes` (open and confirmed cafes by free tables then free seats, stale ones hidden, closed ones last). Change ranking, fit, or thresholds here and in its test, nowhere else.
- `lib/db.ts` → `lib/cafes.ts` — a thin `execute`/`batch` adapter over the D1 binding (a batch is one transaction), then the public queries. The schema lives in `migrations/` and only moves forward: **the database holds the owner's real cafe log, so never drop or reseed tables; every schema change is a new numbered migration** (`wrangler d1 migrations create where2go <name>`). Tables: `cafes` (`demo` marks seeded cafes; `menu`, `facilities`, `rules` are JSON text), `floors`, `areas` (grid rect, `kind` seating/parking, `setting` indoor/outdoor, `smoking`), `cafe_tables` (one row per table: `area_id`, size, free, grid x/y, rot 0/90), `photos` (R2 key; `area_id` null means the cafe itself), and `meta`. A table's `zone` is derived in SQL from its area (prefixed by the floor when the names differ), so `CafeTable` and `groupTables` did not change. The cafe `code` column is the merchant credential and is never selected into a `Cafe`; keep it out of any API response. Table changes set a state rather than toggling, so two staff devices agree; every change or bare confirm stamps `confirmed_at` (freshness) and `manual_at` (keeps the simulator away).
- `lib/simulator.ts` — demo only. No background worker: the finder's poll (`GET /api/cafes`) calls `simulate()`, which claims a tick at most every 15s and flips one table on a random heartbeat cafe that is open and untouched by hand for 10 minutes. `sim_bias` is the share of tables a cafe tends to keep free.
- `lib/seed.ts` — the demo cafes: real cafes near Gejayan, Yogyakarta (real name, address, coordinates, some hours) with invented tables, zones, facilities, rules, and prices; its header comment and per-line "listed"/"assumed" marks say which is which. One cafe has no heartbeat (hidden until its staff confirm). The footer and the note on each cafe page state what is simulated; keep them (see PRODUCT.md, Evidence on Hand).
- `lib/session.ts` — merchant session is the cafe code in an httpOnly cookie; login attempts are limited per IP by the `LOGIN_LIMIT` binding.
- Owner admin (`/admin`, `/api/admin/*`): `middleware.ts` requires a valid Cloudflare Access JWT (`lib/access.ts`, Web Crypto, team and audience from `ACCESS_TEAM_DOMAIN`/`ACCESS_AUD` vars) and rejects cross-origin writes; only `next dev` skips the JWT check. `lib/validate.ts` validates every admin payload (tested), `lib/admin.ts` holds the writes. `saveLayout` replaces a cafe's layout in one batch, updating rows by id so table ids, labels, and free/taken state survive edits, and it refuses ids that belong to another cafe.
- `lib/layout.ts` — grid geometry (30×20 cells, table footprints incl. chairs, overlap, snapping) shared by `components/LayoutEditor.tsx` (pointer-event drag on SVG, no library), `components/FloorPlan.tsx` (read-only plan on the cafe page), validation, and the seed.
- Photos: `components/PhotoManager.tsx` resizes to ≤1600px WebP (JPEG fallback) in the browser; `POST /api/admin/cafes/[id]/photos` checks size (2 MB) and magic bytes, stores under a random key in R2; `GET /api/photos/[key]` serves with an immutable cache.
- `app/api/cafes` (public list), `app/api/cafes/[id]` (public detail: per-table state, address, facilities, rules), `app/api/merchant/session` (enter/leave a cafe), `app/api/merchant/cafe` (read/change the session's cafe).
- `components/CafeDetail.tsx` (`app/kafe/[id]`) — the customer's detail page; polls its cafe every 5s. Photo and floor-plan areas are labeled placeholders by decision, not unfinished work.
- `components/Finder.tsx` — server-rendered initial list, then polls `/api/cafes` every 5s while the tab is visible. Detects count changes between polls to drive the signature interaction: the row slides to its new rank (FLIP in `useRankMotion`) and stays marked for 30s with the event in words ("+1 meja kosong", "1 meja terisi").
- `components/SeatUpdater.tsx` — the merchant's table tiles; optimistic updates with rollback on failure; polls every 10s to stay in sync with other devices at the same cafe.
- UI strings are Indonesian and live inline in the components and `lib/occupancy.ts` formatters; code, comments, and docs are English.
- `app/globals.css` — DESIGN.md tokens as CSS variables and every component class. No CSS framework.

`.impeccable/` holds design-tool state: `surfaces/` (surface brief + direction contract) and `config.json` are committed; `mocks/`, `review/`, `tmp/` are gitignored.
