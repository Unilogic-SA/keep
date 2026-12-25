# Keep

Keep tracks what a company owns and who has it: laptops, phones, cameras, keys, software.
Most assets stay with a person for as long as they work there. Others go out for a few days and
come back. Everything gets a QR label anyone can scan to see what it is or report a problem.

- **People and their assets**: what's with whom, moves from one person to another, a history, and a handover form to sign
- **Assets**: photos, serials, costs, warranties, service dates, CSV import and export
- **Short-term**: loans with a return date, bookings with clash warnings, and kits that travel together
- **Labels and scanning**: print sheets or blank rolls, then scan with a phone camera or a handheld scanner
- **Requests, repairs and stocktakes**: a fault reported from a label becomes a repair, with its cost kept on the asset
- **A home page to work from**: hand out, take back, set up a new starter, send for repair, with a to-do list underneath
- **Reports**: what you own and what you pay for, grouped however you like and exported to a spreadsheet
- **Subscriptions**: renewals, seats and spend, converted to one currency
- **Your company's look**: your logo and colour in the app, on invitations, forms and emails, and for whoever scans a label
- **Roles**: owner, admin, manager and member, with several workspaces per person

## Run it locally

You need Node 22.19 or newer and pnpm.

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm seed       # optional, in a second terminal: a demo company, demo@keep.test / keep-demo-2026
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
rows read a day. Loading the asset list reads a few rows for every asset, so a busy team with
thousands of assets should be on Workers Paid.

## How it's put together

| Folder | What's there |
| --- | --- |
| `src/` | The app: React, TanStack Router and Query, Tailwind. `components/ui` is shadcn/ui as it comes (`components.json` lets its CLI add more), the rest of `components` builds on it |
| `worker/` | The API: Hono and Drizzle, plus the daily reminder job in `jobs.ts` |
| `shared/` | Rules both sides use: permissions, validation, dates, money |
| `migrations/` | The database schema. After editing `worker/db/schema.ts`, run `pnpm db:generate` and add the new file to `MIGRATIONS` in `worker/db/index.ts` |
| `test/` | API tests that run inside the real Workers runtime |

**Passwords** are stretched in the browser (PBKDF2, 600,000 rounds) and stored as a salted hash of
the result. That keeps sign-in within the free plan's 10 ms of processing time per request.

**Labels** hold a random code, never the asset's id, so a lost label can be replaced and the old one stops working.

**Names in the code**: an asset is called `equipment` in the database and the API, and having one is a `checkout`.
A checkout without a due date is theirs to keep. One with a due date is a loan.

**Light and dark**: always light until someone picks dark, or their device's setting, under Settings, Appearance.
