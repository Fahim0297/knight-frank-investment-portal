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
| Globe | d3-geo orthographic projection with Natural Earth outlines (public domain, via `world-atlas`); no map service or tiles |
| Documents | pdf-lib builds the Investment Memorandum PDF on the server |
| Hosting | Vercel |

## Getting started

Requires Node 22+ and a Postgres database. A free [Neon](https://neon.tech) database works (no card needed), or Postgres on your machine.

```bash
npm ci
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

## Navigation

Every browsing view is one page, `/opportunities`, with the choice in the address:
`/opportunities?region=middle-east&country=AE&asset=industrial`. Any view can be bookmarked or shared,
the back button works, and the AI assistant can move an investor around by changing the address.
Unknown or inconsistent values (a country outside the chosen region, say) are dropped.

- **Home:** a search line for the AI Assistant beside "Browse all opportunities", then a slowly turning globe beside the eight region cards. Pointing at or focusing a card turns the globe to that region, highlights its countries and opens the card's description. A "New to market" row shows the three most recently published photographed opportunities, in different asset classes where possible.
- **Region or country overview** (no `asset`): countries and asset-class tiles with counts and price ranges.
- **Listings** (`asset=all` or an asset class): listing cards with a filter panel. Filters are in the address too:
  `q` (search), `city`, `price_min`/`price_max` and `income_min` (GBP), `yield_min`/`yield_max` (%),
  `size_min`/`size_max` (sq ft), `tenure`, `sort` and `page`. Price and income are picked in the display currency
  and stored in GBP; sizes are shown in square metres outside the UK and USA. Filters stay when the region or
  asset class changes; cities reset when the geography changes. Counts in the explorer bar and filter panel
  follow the active filters.
- **Explorer bar,** pinned on every opportunities page: region, country, asset-class tabs and display currency.
- **Property detail** (`/opportunities/<slug>`): photo, key figures in the display currency (with the listing's own
  currency beneath), investment summary, key highlights, location, further details and similar opportunities.
  The sidebar holds the investor journeys: a one-click "Register interest" for investors not ready to sign (stored as
  a lead), then the brief's future functionality: sign a confidentiality agreement, download a watermarked
  Investment Memorandum built as a PDF on request, and "Speak to Knight Frank". No emails are sent.

## AI conversational search

An "Ask our AI Assistant" button on every page (and a search line on the home page) opens a chat panel. On the
first visit of a session a small hint above the button suggests a question; listing pages offer follow-ups that refine
the results on screen, an empty result offers the closest matches, and property pages offer similar opportunities. Questions such as "Compare the three highest-yielding office assets in the UK" or "hotels in the Middle East
below AED 500 million" are turned into the portal's own search (region, country, city, asset class, price in any
currency, yield, income, size, tenure, order and "top N"), and the answer comes from the database: a summary, the
criteria as chips, the best matches or a side-by-side comparison, and a link to the full filtered list. Follow-ups
("only freehold", "what about Asia?") refine the previous answer; on a listing page the first question starts from
that page. A search that finds nothing says which single change would bring results back, and shows those listings.

- **Built-in rules:** `src/lib/assistant/interpret.ts` reads questions without any AI service, and is always the fallback.
- **Optional open model:** `src/lib/assistant/language-model.ts` sends the question to an open model through any
  OpenAI-compatible API: Groq's free tier for the hosted demo, or Ollama on your own computer. Models are tried in
  order, then the rules. The model only fills in search criteria (a tool call, checked against a strict schema); it
  never sees listing data, so it cannot invent results.
- Questions are stored in `assistant_queries`; each investor may ask 30 questions per 10 minutes.

See [docs/DATABASE.md](docs/DATABASE.md) for the schema, [docs/SECURITY.md](docs/SECURITY.md) for how accounts and data are protected, and [docs/PRODUCT-METRICS.md](docs/PRODUCT-METRICS.md) for the measures each feature is built to move.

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
- [x] Step 3: globe landing page, region and asset-class navigation, display currency
- [x] Step 4: listing cards, search, filters, sorting and pages
- [x] Step 5: property detail page, NDA, Investment Memorandum and enquiries
- [x] Step 6: AI conversational search
- [ ] Step 7: shortlist, compare, recently viewed, recommendations, admin
- [ ] Step 8: polish, tests and deployment
