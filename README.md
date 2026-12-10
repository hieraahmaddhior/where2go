# where2go

A platform to monitor live occupancy of cafes.

Cafe-goers see a ranked list of nearby cafes by seats free and can filter by party size. Cafe staff mark their own tables free or taken with a cafe code. The interface is in Indonesian.

## Run

```bash
npm install
npm run db:migrate
npm run seed
npm run dev
```

Open http://localhost:3000 for the finder (tap a cafe for its detail page), http://localhost:3000/merchant for the staff screen, and http://localhost:3000/admin for the owner's cafe log and floor-plan editor.

Data lives in a local D1 database and photos in a local R2 bucket, both simulated by wrangler under `.wrangler/` (gitignored); no Cloudflare account is needed to develop. Cafe codes are random per seed and written to `data/demo-codes.txt` (gitignored).

## Demo data

The demo uses real cafes around 99 Coffee Roaster on Jl. Affandi (Gejayan), Yogyakarta. Names, addresses, coordinates, and some opening hours are real (read from Google Maps on 2026-10-13). Table layouts, facilities, rules, prices, the remaining hours, and all table activity are invented; `lib/seed.ts` marks which is which, and the interface says so on every page.

`npm run seed` replaces the demo cafes and generates new codes; cafes added through `/admin` are kept.

## Demo behavior

- While the finder or a cafe page is open, a simulator seats or clears one table about every 15 seconds. It skips closed cafes and any cafe changed by hand in the last 10 minutes.
- One cafe (Kala Liyangan Coffee) starts hidden: open its staff screen and tap "Masih benar" to put it on the board.
- Each cafe follows its own opening hours in WIB; outside them the board shows it as closed.

## Checks

```bash
npm test
npm run typecheck
```

## MVP limits

- Cafe codes are the only merchant credential. Code guessing is slowed by an in-memory, per-process limiter; this is not production-grade auth.
- The finder polls every 5 seconds; there is no push channel.
- Demo table layouts, zones, prices, facilities, rules, and some opening hours are invented and seeded. Real cafes are added through `/admin`.
- Cafe photos and floor plans are placeholders.
- The cafes are real places, but nothing about their tables, facilities, rules, or prices came from them.

## Deploy (Cloudflare)

One-time setup, from this folder:

```bash
npx wrangler login
npx wrangler d1 create where2go        # paste the printed database_id into wrangler.jsonc
npx wrangler r2 bucket create where2go-photos
npx wrangler d1 migrations apply where2go --remote
npm run deploy
```

Then protect the admin with Cloudflare Access (Zero Trust dashboard, free): add a self-hosted application for `<your-worker-domain>/admin` and `<your-worker-domain>/api/admin`, with a policy allowing only your email. Copy the team domain (`<team>.cloudflareaccess.com`) and the application's audience (AUD) tag into `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` in `wrangler.jsonc`, and deploy again. Until both are set, every admin route returns 403.

Optional: `npm run seed -- --remote` loads the demo cafes into the deployed database.
