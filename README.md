# Knight Frank Global Investment Portal (prototype)

A working prototype of a private investment portal where Knight Frank clients can browse commercial real estate opportunities by region and asset class, search and filter them, and ask an AI assistant questions about them.

Built for the Knight Frank AI & Technology Developer Intern technical challenge.

> **Prototype.** UK listings are transcribed from a Knight Frank Private Office brochure (October 2024). Listings in every other region are **fictional sample data**, clearly labelled as such in the portal and the database.

## Stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Database | PostgreSQL (Neon in production) with Drizzle ORM |
| Sign-in | Better Auth (email and password, database sessions, admin roles) |
| Hosting | Vercel |

## Getting started

Requires Node 22+ and a Postgres database. A free [Neon](https://neon.tech) database works (no card needed), or Postgres on your machine.

```bash
npm install
cp .env.example .env.local     # then fill in the values
echo "BETTER_AUTH_SECRET=$(openssl rand -base64 32)" >> .env.local
npm run db:setup               # create tables, load the data and create the demo accounts
npm run dev                    # http://localhost:3000
```

## Data

| Path | Contents |
|---|---|
| `data/source/uk-private-office-oct-2024.json` | 59 brochure listings transcribed page by page; 47 included in the portal |
| `data/sample/illustrative-listings.json` | 55 fictional listings across the seven other regions |
| `data/reference/` | Regions, countries, currencies and asset classes |
| `data/images/properties/` | 48 photos taken from the brochure |
| `docs/data-quality-report.md` | Every check, correction and exclusion |

`npm run data:check` re-runs the arithmetic checks on the brochure data (price ÷ size against £ per sq ft, and income against the stated net initial yield) and rewrites the report.

See [docs/DATABASE.md](docs/DATABASE.md) for the schema and [docs/SECURITY.md](docs/SECURITY.md) for how accounts and data are protected.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the app locally |
| `npm run test` | Run the tests (database tests run only when `TEST_DATABASE_URL` points at a throwaway database) |
| `npm run data:check` | Check the brochure data and write the quality report |
| `npm run db:setup` | Apply migrations, seed the data and create the demo accounts |
| `npm run users:seed-demo` | Create the demo investor and admin if missing (passwords from `.env.local`) |
| `npm run users:seed-demo -- --reset` | Reset the demo accounts' passwords to the values in `.env.local` |
| `npm run users:create -- email "Name" investor "Company"` | Create an account; asks for the password |
| `npm run users:reset-password -- email` | Admin password reset; signs the user out everywhere |
| `npm run db:studio` | Browse the database |

## Project status

- [x] Step 0: project setup
- [x] Step 1: data extraction, checks, database schema and seed
- [x] Step 2: brand and secure sign-in
- [ ] Step 3: portal and region landing page
- [ ] Step 4: listings, filters and map
- [ ] Step 5: property detail page
- [ ] Step 6: AI assistant
- [ ] Step 7: shortlist, compare, recently viewed, recommendations, admin
- [ ] Step 8: polish, tests and deployment
