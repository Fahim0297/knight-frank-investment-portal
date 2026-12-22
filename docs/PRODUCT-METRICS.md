# Product metrics

The portal exists to turn institutional interest into qualified conversations with Knight Frank. Each feature is
built to move one of four measures, and every measure except saved searches can already be read from the
database: the portal records questions, shortlists, registered interest, agreements, downloads and enquiries as they
happen.

| Stage | What the investor does | Measure |
|---|---|---|
| Discover | Explores regions, asset classes, new listings and the AI Assistant | **Assistant use:** share of signed-in investors who ask the AI Assistant at least one question |
| Commit | Registers interest, signs the NDA, downloads the memorandum | **NDA rate:** share of investors who sign at least one confidentiality agreement |
| Transact | Asks to speak to Knight Frank | **Enquiries per listing** |
| Return | Comes back for new opportunities that match their mandate | **Saved searches:** share of investors with a saved search (next step) |

## Feature to measure

| Feature | Measure it moves | Why |
|---|---|---|
| Home search line, "Ask our AI Assistant" button and first-visit hint | Assistant use | The quickest route from a mandate ("logistics in Europe above 6%") to a shortlist |
| Follow-ups above listing results, closest matches for empty results | Assistant use | Investors refine instead of abandoning a search; empty results stop being dead ends |
| Questions that found nothing (`assistant_queries.result_count = 0`) | Enquiries per listing | Shows the team unmet demand to source stock for |
| Globe, region and asset-class navigation, display currency | Assistant use and NDA rate | Investors reach relevant listings in their own currency and units |
| "New to market" row | NDA rate | Puts the newest photographed opportunities in front of every investor at sign-in |
| "Register interest" (one click) | NDA rate | Captures investors not ready to sign as leads the team can follow up |
| NDA and watermarked Investment Memorandum | NDA rate | Agreement unlocks the memorandum straight away, without waiting for the team |
| "Ask for similar opportunities" on property pages | Enquiries per listing | Keeps an investor who rejects one listing looking at others like it |
| Questions about a property in the assistant ("Is it freehold? What's the WAULT?") | Assistant use | Investors check the figures that decide their interest without opening the memorandum |
| Shortlist and side-by-side comparison | NDA rate | Narrows a search to the few opportunities worth an NDA, and gives the team a strong signal of intent |
| "Speak to Knight Frank" with topic and preferred contact | Enquiries per listing | Each enquiry arrives already qualified: listing, topic and how to reply |
| Saved searches with alerts (planned) | Saved searches | Brings investors back when matching stock is listed |

## Reading the measures

Active investors are those who signed in during the period; sign-ins are kept in the append-only audit log.

```sql
-- Assistant use: share of investors active in the last 30 days who asked at least one question
with active as (
  select distinct user_id from audit_events
  where event_type = 'sign_in_succeeded' and occurred_at > now() - interval '30 days'
), asked as (
  select distinct user_id from assistant_queries where created_at > now() - interval '30 days'
)
select count(asked.user_id) as asked, count(*) as active,
       round(100.0 * count(asked.user_id) / nullif(count(*), 0), 1) as assistant_use_pct
from active left join asked using (user_id);

-- Unmet demand: recent questions that found nothing
select created_at, message, search_href from assistant_queries
where result_count = 0 order by created_at desc limit 20;

-- NDA rate: share of active investors who signed at least one agreement in the last 30 days
with active as (
  select distinct user_id from audit_events
  where event_type = 'sign_in_succeeded' and occurred_at > now() - interval '30 days'
), signed as (
  select distinct user_id from nda_agreements where agreed_at > now() - interval '30 days'
)
select round(100.0 * count(signed.user_id) / nullif(count(*), 0), 1) as nda_rate_pct
from active left join signed using (user_id);

-- Shortlisted opportunities that went on to an NDA
select count(*) as shortlisted, count(n.id) as signed,
       round(100.0 * count(n.id) / nullif(count(*), 0), 1) as shortlist_to_nda_pct
from shortlist_items s
left join nda_agreements n on n.user_id = s.user_id and n.property_id = s.property_id;

-- Registered interest that went on to an NDA
select count(*) as leads, count(n.id) as signed,
       round(100.0 * count(n.id) / nullif(count(*), 0), 1) as interest_to_nda_pct
from interest_registrations i
left join nda_agreements n on n.user_id = i.user_id and n.property_id = i.property_id;

-- Enquiries per listing, beside the earlier steps for the same listing
select p.reference_code, p.name,
       (select count(*) from shortlist_items s where s.property_id = p.id) as shortlisted,
       (select count(*) from interest_registrations i where i.property_id = p.id) as interest,
       (select count(*) from nda_agreements n where n.property_id = p.id) as ndas,
       (select count(distinct d.user_id) from im_downloads d where d.property_id = p.id) as memorandum_readers,
       (select count(*) from enquiries e where e.property_id = p.id) as enquiries
from properties p
where p.archived_at is null
order by enquiries desc, ndas desc, interest desc
limit 20;
```

## Next steps for measurement

- **Listing views** (`property_views`, planned) give each listing a true NDA rate: agreements divided by investors
  who opened it. They also power "recently viewed" and recommendations.
- **Saved searches** store an assistant answer or filtered list; the measure is the share of active investors with
  at least one, and how many return through an alert.
- **A team dashboard** would show these queries for the Knight Frank team, with unmet demand by region and asset class.
