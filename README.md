# Keep

Keep tracks what an agency owns and pays for: cameras, laptops, lights, software.
Every item gets a printed QR label. Anyone who scans it can see what it is, check it out,
or report a fault, and people without an account can report one too.

- **Equipment**: photos, serials, costs, warranties, service dates, full history, CSV import and export
- **Checkouts and bookings**: who has what, when it's due, and warnings before two shoots clash
- **Labels and scanning**: print sheets or blank rolls, then scan with a phone camera or a handheld scanner
- **Requests and repairs**: a fault reported from a label becomes a repair, with its cost kept on the item
- **Kits and stocktakes**: check a whole kit out at once, and find what's missing by walking the shelves
- **Subscriptions**: renewals, seats and spend, converted to one currency
- **People**: owner, admin, manager and member roles, several workspaces per person

## Run it locally

You need Node 22.19 or newer and pnpm.

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm seed       # optional, in a second terminal: a demo agency, demo@keep.test / keep-demo-2026
pnpm test
```

Local data lives in `.wrangler/`. Nothing touches Cloudflare.

## Deploy

Keep is one Cloudflare Worker with a D1 database and an R2 bucket, all named in `wrangler.jsonc`.
Pushing to the branch connected in Workers Builds deploys it, with the deploy command
`npx wrangler deploy` and no build command. Other branches get a preview with its own test
database and bucket, so trying something out never touches real data. From your own machine, run `pnpm run deploy`.

The database updates itself on the first request after a deploy.

To run a separate copy, create its own database and bucket and put their names and id in `wrangler.jsonc`:

```bash
pnpm wrangler d1 create keep-db
pnpm wrangler r2 bucket create keep-files
```

### Email (optional)

Without email, Keep shows invitation and reset links for an admin to copy and send. To have it
send them itself, along with reminders, verify a domain at [Resend](https://resend.com) and add two
values to the Worker under Settings → Variables and Secrets:

| Name | Type | Example |
| --- | --- | --- |
| `RESEND_API_KEY` | Secret | `re_...` |
| `EMAIL_FROM` | Text | `Keep <keep@agency.com>` |

### Locked out

An admin can make a reset link for anyone in People. If the only owner is locked out:

```bash
pnpm reset-link you@agency.com https://your-keep-address
```

### Cloudflare's free plan

Keep is built to fit it. The limits you'd meet first are 100,000 requests and 5 million database
rows read a day. Loading the equipment list reads a few rows for every item, so a busy team with
thousands of items should be on Workers Paid.

## How it's put together

| Folder | What's there |
| --- | --- |
| `src/` | The app: React, TanStack Router and Query, Tailwind, shadcn-style components |
| `worker/` | The API: Hono and Drizzle, plus the daily reminder job in `jobs.ts` |
| `shared/` | Rules both sides use: permissions, validation, dates, money |
| `migrations/` | The database schema. After editing `worker/db/schema.ts`, run `pnpm db:generate` and add the new file to `MIGRATIONS` in `worker/db/index.ts` |
| `test/` | API tests that run inside the real Workers runtime |

**Passwords** are stretched in the browser (PBKDF2, 600,000 rounds) and stored as a salted hash of
the result. That keeps sign-in within the free plan's 10 ms of processing time per request.

**Labels** hold a random code, never the item's id, so a lost label can be replaced and the old one stops working.
