# Deploying the Next.js R1 app with the existing PostgreSQL data

The original Flask/Render application and its PostgreSQL database must remain available
until the new app has been rehearsed and explicitly cut over. Do not point the new app
at the live Flask database and run the new Drizzle migrations against it.

## 1. Preserve the existing database

Keep the existing Flask database as the source of truth while preparing the new app.
In Neon, create a **separate branch from the existing Flask database** (or a separate
database copy) for the Next.js app. This gives the new app a safe, isolated target while
reusing the same PostgreSQL provider and starting with a copy of the existing data.

Use two different connection strings:

- `SOURCE_DATABASE_URL`: the existing Flask PostgreSQL database, direct connection.
- `DATABASE_URL`: the new isolated target branch, direct connection for migrations/import.

Never use the same database for source and target. The import script refuses identical
source/target database identities and refuses to import into a target containing business
records.

## 2. Create the new schema on the target branch

Run migrations against the target branch's **direct** connection string:

```bash
DATABASE_URL="<target direct connection string>" npx drizzle-kit migrate
```

This repository currently contains migrations `0000` through `0004`. They create the
Next.js schema, audit/payment tables, and stable customer/vehicle relationships. Do not
run these migrations against the live Flask database: the initial migration creates
tables that already exist there.

## 3. Rehearse the Flask data import

Set both URLs locally (for example in an untracked `.env.local` file), then run:

```bash
npx tsx scripts/import-from-flask.mts
```

This is a dry run. It reads from the source and checks invoice totals, loyalty history,
and target emptiness. It also creates stable customer/vehicle links in the target from
the imported invoice history. Review every `CHECK`, `MATCH`, and skipped-column note.

Only after the dry run is clean, run:

```bash
npx tsx scripts/import-from-flask.mts --apply
```

The import writes to the target in one transaction. It does not write to the source.
Keep a database backup before applying.

## 4. Configure the deployed app

For the running Next.js app, set these Production environment variables:

- `DATABASE_URL`: the target branch's **pooled** Neon connection string (host contains
  `-pooler`, with `sslmode=require`).
- `SESSION_SECRET`: a random secret of at least 32 characters.

Do not set `SOURCE_DATABASE_URL` in Vercel/production. It is only for the one-time
local import. The runtime uses a small reusable PostgreSQL connection pool and
`prepare: false` for PgBouncer compatibility.

Build/start commands:

```bash
npm run build
npm start
```

After deployment, open `/api/health`. A successful response reports
`{"status":"ok","database":"connected"}`. A failure returns HTTP 503 without exposing
database credentials or internal error details.

## 5. Cutover checklist

Do not switch staff to the Next.js app until all checks pass:

1. Compare invoice counts and totals with the Flask app.
2. Check customers, vehicles, invoice history, loyalty cards, visits, packages, and
   redemptions.
3. Verify customer IDs and vehicle IDs have been backfilled for matching historical
   invoices.
4. Test normal billing, split/partial payments, loyalty billing, prepaid redemption,
   free-wash redemption, edits, and cancellations.
5. Keep the Flask app available as a read-only fallback.
6. Cut over only when the shop is closed and the owner approves.

## Backups and secrets

- Take a database backup before import and before cutover.
- Never commit `.env`, `.env.local`, or real connection strings.
- Rotate any credential that has been exposed.
- Never run integration tests against production; tests may truncate tables.
