# Dial Calibre Commerce Backend

The commerce API and administration service for Dial Calibre. The backend uses Medusa v2 with PostgreSQL and includes custom features for watch-store workflows.

## Features

- Medusa commerce APIs for products, regions, carts, checkout, customers, and orders
- Custom customer wishlists, including guest wishlist synchronization
- Appointment booking with duplicate-slot protection
- Custom password reset and email verification routes
- Order cancellation and order lifecycle email notifications
- S3-compatible media storage configuration
- Stripe payment support through Medusa's payment modules

## Tech stack

- Node.js 20 or newer and Medusa 2.18
- PostgreSQL 15 or newer
- Redis for the event bus and background jobs
- TypeScript custom modules and workflows
- S3-compatible object storage and SMTP for configured production email/media services

## Requirements

- Node.js 20+
- npm
- PostgreSQL and Redis

## Local setup

From this directory, install dependencies and create a local environment file:

```bash
npm install
cp .env.template .env
```

Set at least the local `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `COOKIE_SECRET`, and CORS values in `.env`. Use unique secrets for local development; production secrets must each be at least 32 characters. Configure storage and SMTP variables when using those services. Never commit `.env` or paste secret values into issues.

Start the backend:

```bash
npm run dev
```

The API is available at [http://localhost:9000](http://localhost:9000), and the Medusa admin is at [http://localhost:9000/app](http://localhost:9000/app).

## Useful scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local Medusa development server |
| `npm run build` | Build the Medusa application |
| `npm run start` | Start the built application |
| `npm run lint` | Run Medusa lint checks |
| `npm run seed` | Run the watch catalog seed script |

## Custom code locations

- `src/modules/wishlist` - customer wishlist data and service
- `src/modules/appointment` - appointment model and service
- `src/api/store` - custom store endpoints
- `src/workflows` - commerce workflows, including appointment creation
- `src/subscribers` - order, email verification, and account lifecycle handlers

## Storefront connection

Set the storefront's `NEXT_PUBLIC_MEDUSA_BACKEND_URL` to this server and use a publishable key created in the Medusa admin. Set `STORE_CORS`, `ADMIN_CORS`, and `AUTH_CORS` to the origins that need access.
