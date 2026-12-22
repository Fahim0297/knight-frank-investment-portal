# Knight Frank Global Investment Portal: technical note

Fahim Abdul Gani · 22 December 2026

## Summary

A working prototype of the portal, built with Next.js and PostgreSQL. Investors sign in, explore 102 opportunities by region and asset class, search and filter, ask an AI assistant in plain English, and move from interest to NDA, Investment Memorandum and enquiry.

- **Live prototype:** the link and a demo login are in the covering email.
- **Source code:** [github.com/Fahim0297/knight-frank-investment-portal](https://github.com/Fahim0297/knight-frank-investment-portal)
- **Stack:** Next.js 16 (React 19, TypeScript) and Tailwind CSS; PostgreSQL on Neon with Drizzle ORM; Better Auth; d3-geo for the globe; pdf-lib for memoranda; open models on Groq (gpt-oss-20b, Qwen 3.8) for the assistant; Vitest and Playwright for tests; hosted on Vercel in Frankfurt.

## Architecture

- **Pages:** rendered on the server from one database view of listings, with prices also held in pounds so any currency can be filtered. Every filter lives in the page address, so any view can be shared or bookmarked.
- **Assistant:** an open model fills in a strict search form, which the portal checks; built-in rules do the same if the model is unavailable. The database then runs the portal's own search, and the reply is written by code from the results. Questions about a named property are answered straight from its record.
- **Security:** invite-only accounts, a breached-password check, lockout after five failed attempts, an append-only audit log, a per-request content security policy, photos served only to signed-in investors and memoranda watermarked with the investor's name.

## Key decisions

- **The model translates; the database answers.** No property or figure can be invented, listing data never leaves the portal, the free tier covers it, and the assistant keeps working without the model. The trade-off: it gives no opinions on markets.
- **Real sign-in and data protection** rather than a demo login, because the portal holds investors' identities, NDAs and memoranda.
- **Real data first.** UK listings are transcribed from Knight Frank's Private Office tracker and checked, with a data quality report; other regions use clearly labelled fictional samples.
- **Built around the investor:** prices in their chosen currency, sizes in sq m outside the UK and US, and a clear route from registering interest to NDA, memorandum and enquiry, with each step recorded for the team.

## Features completed

- Sign-in; a landing page with a turning globe and the eight regions; the six asset classes; listing cards with every figure the brief lists.
- Switching region, country, asset class and filters without leaving the listings; search, nine filters and sorting.
- AI assistant: the brief's four example questions, follow-ups, comparisons, closest matches when nothing fits, and questions about a named property.
- Property pages with key figures, highlights, location and similar opportunities.
- Register interest, NDA, a watermarked Investment Memorandum (PDF) and "Speak to Knight Frank".
- Shortlist with side-by-side comparison, a "New to market" row, a display currency, and layouts for phones and tablets, backed by 109 automated tests.

## Not built, and why

- **Map view, recently viewed and "Recommended for you":** recommendations need activity history, so the shortlist and comparison came first as the clearest signals of intent.
- **Knight Frank back office:** accounts are created by script; the time went to the investor experience the brief centres on.
- **Email (password reset, alerts) and e-signature:** no email service on a free stack; NDAs are recorded as dated agreements instead.
- **Portfolio and client branding:** there is no client data to show yet.

## What I would build next

1. A Knight Frank team dashboard: leads, the NDA funnel, and unmet demand from assistant questions that found nothing. The queries are already in [PRODUCT-METRICS.md](PRODUCT-METRICS.md).
2. Recently viewed and recommendations built from shortlists, searches and NDAs.
3. Saved searches with email alerts when matching stock is listed.
4. A listing editor for the team: metrics, photos, memorandum, confidentiality and archiving.

## Time, tools and where AI was used

- **Time:** about 20 to 25 hours, spread over six days at 2 to 5 hours a day.
- **Tools:** Claude (Anthropic) as the main development partner, used through the Claude app connected to my Mac; VS Code; Git and GitHub; Vercel; Neon; Groq.
- **Where AI was used:** interpreting the brief and planning the build in steps; transcribing and checking the brochure data; designing the database; writing the interface, server code and tests; security and accessibility reviews; documentation. I set the product direction and priorities, reviewed each step on screen, and asked for changes where the design or wording fell short. In the product itself, open models on Groq read the assistant's questions.
