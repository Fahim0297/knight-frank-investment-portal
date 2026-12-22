# Database

PostgreSQL, managed with [Drizzle ORM](https://orm.drizzle.team). The schema lives in `src/db/schema/`; migrations are plain SQL in `drizzle/`.

## Design rules

- **Readable names.** Tables and columns are written out in full, in snake_case. Units go in the column name where it matters: `size_sq_ft`, `net_initial_yield_pct`, `wault_years`.
- **Store what the source says.** Figures are kept exactly as stated in the brochure. Every correction or assumption is recorded in `property_data_notes`, so any number can be traced back to its source page.
- **Money in its own currency.** `asking_price` is held in the listing's `currency_code` and converted only for display, using one indicative rate per currency in `currencies`.
- **The database checks itself.** Enum types limit status fields to known values, and check constraints reject impossible data: a negative price, a 45% yield, or a listing with no price that isn't marked "on application".
- **Nothing is deleted.** Listings are archived (`archived_at`), never removed, so history and enquiries stay intact.
- **Comments in the database.** Every table and the less obvious columns carry a `COMMENT`, so any database tool shows what they mean.

## Tables

```mermaid
erDiagram
    regions ||--o{ countries : contains
    countries ||--o{ properties : "located in"
    asset_classes ||--o{ properties : "classed as"
    currencies ||--o{ properties : "priced in"
    properties ||--o{ property_images : has
    properties ||--o{ property_highlights : has
    properties ||--o{ property_data_notes : "audited by"
    users ||--o{ shortlist_items : shortlists
    properties ||--o{ shortlist_items : "saved in"
    users ||--o{ interest_registrations : registers
    properties ||--o{ interest_registrations : "of interest"
    users ||--o{ nda_agreements : signs
    properties ||--o{ nda_agreements : "covered by"
    users ||--o{ im_downloads : downloads
    properties ||--o{ im_downloads : "memorandum of"
    users ||--o{ enquiries : sends
    users ||--o{ assistant_queries : asks
    properties |o--o{ enquiries : about

    regions { text id PK "middle-east" }
    countries { char code PK "AE" char numeric_code "784" text region_id FK }
    currencies { char code PK "AED" numeric units_per_gbp }
    asset_classes { text id PK "industrial" }
    properties {
        uuid id PK
        text reference_code "KF-UK-014"
        text slug
        char country_code FK
        text asset_class_id FK
        char currency_code FK
        numeric asking_price
        numeric net_initial_yield_pct
        numeric annual_income
        integer size_sq_ft
        enum tenure
        enum data_source
    }
```

| Table | What it holds |
|---|---|
| `regions` | The eight regions from the brief, in display order |
| `countries` | ISO country codes (letters, and the numeric code that matches the world map), each linked to a region |
| `currencies` | 16 currencies with an indicative rate against GBP (rates taken 17 Dec 2026; Gulf currencies derived from their US dollar pegs) |
| `asset_classes` | The six asset classes from the brief |
| `properties` | One row per opportunity: location, deal terms, income, building and source |
| `property_images` | Photos in display order, served only to signed-in users |
| `property_highlights` | Bullet-point selling points |
| `property_data_notes` | Audit trail of every data correction and assumption |
| `users` | People who can sign in: name, email, company, role (investor or admin), display currency (`preferred_currency`; empty means each listing's own currency), suspended flag |
| `sessions` | One row per signed-in device; deleting a row signs that device out |
| `accounts` | Sign-in methods; for email and password, a salted scrypt hash (never the password) |
| `verifications` | Short-lived one-time values used by Better Auth |
| `login_throttle` | Failed sign-in counters per email and IP, keyed by SHA-256 hash |
| `audit_events` | Append-only security log (a trigger blocks edits and deletes) |
| `shortlist_items` | Each investor's shortlist: one row per investor and property, keyed by both, with the date added |
| `interest_registrations` | Leads: an investor registered interest in a property with one click, before signing anything. One per investor and property, with a status the team updates (`new`, `in_progress`, `closed`) |
| `nda_agreements` | Confidentiality agreements accepted in the portal: one per investor and property, with the typed signature and terms version. Each unlocks that property's Investment Memorandum |
| `im_downloads` | Every Investment Memorandum download, by investor and property |
| `assistant_queries` | Questions asked of the assistant: the words, the portal search they became, how many listings matched, and whether the built-in rules or a language model (named in `model`) read them |
| `enquiries` | "Speak to Knight Frank" requests: topic, email or phone (a phone number is required when phone is chosen), message, and a status the team updates (`new`, `in_progress`, `closed`) |

**View `property_listings`.** A readable summary that joins each listing to its country, region, asset class and currency, and adds `asking_price_gbp`, `asking_price_usd`, `annual_income_gbp`, `size_sq_m` and the cover photo (`cover_image_file`). It hides drafts and archived listings.

## Enum values

| Type | Values |
|---|---|
| `listing_status` | available, under_offer, sold, withdrawn |
| `sale_method` | private_treaty, auction, share_sale |
| `price_basis` | asking, guide, on_application |
| `income_basis` | passing_rent, net_operating_income, estimated_rental_value |
| `tenure` | freehold, long_leasehold, leasehold |
| `occupancy` | vacant, single_let, multi_let, part_let, owner_operated, unknown |
| `data_source` | knight_frank_brochure, illustrative_sample |
| `user_role` | investor, admin |
| `audit_event_type` | sign_in_succeeded, sign_in_failed, sign_in_blocked, signed_out, password_changed, password_reset_by_admin, sessions_revoked, user_created, nda_signed, im_downloaded, enquiry_sent, interest_registered |
| `enquiry_status` | new, in_progress, closed (enquiries and registered interest) |
| `enquiry_topic` | further_information, arrange_call, arrange_viewing, pricing_and_terms |
| `contact_method` | email, phone |
| `assistant_engine` | rules, language_model |

## Example queries

The brief's example questions, answered in SQL:

```sql
-- Logistics assets in Europe yielding above 6.5%
select reference_code, name, city, net_initial_yield_pct
from property_listings
where region = 'Europe' and asset_class_id = 'industrial' and net_initial_yield_pct > 6.5;

-- The three highest-yielding office assets in the UK
select name, city, net_initial_yield_pct, asking_price, wault_years
from property_listings
where region = 'UK' and asset_class_id = 'offices' and net_initial_yield_pct is not null
order by net_initial_yield_pct desc
limit 3;

-- Recent security events
select occurred_at, event_type, u.email, ip_address
from audit_events e left join users u on u.id = e.user_id
order by occurred_at desc
limit 20;

-- Every correction made to a listing's data
select p.name, n.field_name, n.issue, n.action_taken
from property_data_notes n join properties p on p.id = n.property_id
order by p.name;
```

## Planned tables (later steps)

| Table | Purpose |
|---|---|
| `investor_profiles` | Company, relationship manager, preferred regions, asset classes, lot size and target yield |
| `saved_properties` | Shortlists |
| `property_views` | Recently viewed, and activity for recommendations |

## Working with the database

```bash
npm run db:migrate   # apply migrations
npm run db:seed      # load reference data and listings (safe to repeat)
npm run db:studio    # browse the data in Drizzle Studio
npm run db:generate  # create a migration after changing src/db/schema
```
