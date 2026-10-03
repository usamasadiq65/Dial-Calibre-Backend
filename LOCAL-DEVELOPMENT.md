# Local development database

Local development uses a separate PostgreSQL 18 database and Redis on this computer. The local PostgreSQL database contains a snapshot of Neon, including products, inventory, sold statuses, accounts and bookings. Later changes in either database do not synchronize automatically.

## Start development

From `medusa/apps/backend`:

```bash
npm run db:local:up
npm run dev
```

From `medusa/apps/storefront`:

```bash
npm run dev
```

The local storefront uses `http://localhost:9000`; PostgreSQL listens only on `127.0.0.1:55432`, and Redis on `127.0.0.1:56379`. Data survives container stops and restarts in Docker volumes.

## Configuration

The backend's development command loads `.env.development.local` before Medusa loads its existing `.env`. The local command refuses a database URL outside localhost. Copy `.env.development.template` to `.env.development.local` when setting up another machine.

The storefront's `.env.development.local` sets the local backend URL. The existing publishable API key continues to work because the live database was copied. Local SMTP and Resend credentials are disabled in these overrides.

Local overrides and database snapshots in `.local-db/` are ignored by Git. The snapshot contains account and customer data and must remain private.

## Migrations and seeds

```bash
npm run db:local:migrate
SEED_MODE=new DATA_FILE=./src/migration-scripts/data/watches-3.json npm run seed:local
```

The existing `npm run seed` still uses the existing `.env` connection, so use `seed:local` for local changes. The restored copy already contains the watches and does not need seeding.

## Stop containers without deleting data

```bash
npm run db:local:stop
```

## Production

Vercel continues using its existing Neon and Redis environment variables. Production build/start commands do not load `.env.development.local`. Production SSL remains enabled. `npm run dev:neon` is an explicit option for developing against the original `.env` connection.
