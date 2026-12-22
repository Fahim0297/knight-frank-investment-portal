# Security

How the portal protects accounts and data. Built on [Better Auth](https://www.better-auth.com), with every auth action running server-side through our own code.

## Accounts

- **Invite only.** There is no sign-up page. Accounts are created by an administrator (`npm run users:create`, and the admin screen in a later step).
- **Two roles.** `investor` can browse; `admin` can also manage users and listings. Admin-only pages return "No access" to investors.
- **Suspension, not deletion.** Setting `users.banned` blocks sign-in and ends the user's sessions.

## Passwords

- **Rules:** 12 to 128 characters (NIST SP 800-63B: length over complexity).
- **Leaked password check:** passwords found in known data breaches are rejected. Only the first five characters of the password's SHA-1 hash are sent to the Have I Been Pwned service (k-anonymity), never the password.
- **Storage:** salted scrypt hashes only (`accounts.password`). The password itself is never stored or logged.
- **Reset:** an admin runs `npm run users:reset-password -- person@example.com`. This sets a new password, signs the user out everywhere and clears any lockout. Self-service email reset is a planned next step.

## Sign-in

- **No account discovery.** A wrong password and an unknown email give the same message, take the same time (Better Auth hashes even for unknown emails) and count towards lockout in the same way.
- **Lockout:** 5 failed attempts for an email within 15 minutes locks it for 15 minutes; 20 from one IP address blocks that IP. Counters are stored as SHA-256 hashes (`login_throttle`). Failed current-password checks on the Change password form count too. After a wrong password the message says how many attempts are left; it reads the same for an unknown email, so it reveals nothing about which accounts exist.
- **Safe redirects:** after sign-in, users only return to pages on this site.

## Sessions

- **Cookie:** random token, `HttpOnly` (unreadable by page scripts), `Secure` on HTTPS, `SameSite=Lax`.
- **Database-checked:** sessions live in `sessions` and every request checks them (no cookie cache), so ending a session or suspending a user takes effect immediately.
- **Lifetime:** 7 days, extended at most once a day while in use.
- **Control:** users can see where they are signed in and sign out other devices. A password change ends all other sessions.

## Page protection (two layers)

1. `src/proxy.ts` sends visitors without a session cookie to the sign-in page.
2. Every page, server action and route verifies the session against the database (`requireUser()` / `requireAdmin()`). The first layer alone is not trusted.

Property photos are served from outside `/public` by a route that checks the session and accepts only plain file names, so nothing else on the server can be reached.

The Investment Memorandum route checks the session and that this investor has signed the property's confidentiality agreement (403 otherwise). Each PDF is built on request, watermarked on every page with the investor's name and company, sent with `Cache-Control: private, no-store`, and logged in `im_downloads` and the audit log. Enquiries are limited to five per investor per hour.

The assistant runs as a server action that checks the session, accepts questions of up to 500 characters and only
portal addresses (`/opportunities…`, a listing page or a property page) as context, and allows 30 questions per investor per 10 minutes. If an open
language model is configured, only the question, the previous search and the lists of region, country and asset-class
codes are sent to it; no listing data, names or emails. Its answer must match a strict schema and can only set search
filters, which the database then applies, so a question written to manipulate the model can at worst produce an odd
search. Questions about a named property are answered from the database without the model. The model's address must use https (except a server on the same computer), and its key is sent only as a
bearer token and never logged. Groq processes questions in the United States; Ollama keeps them on the machine.

## Browser protections

- **Content Security Policy** with a fresh nonce per request: the browser only runs scripts this app sent. No inline scripts, plugins or framing.
- **Headers:** HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, strict `Referrer-Policy`, `Permissions-Policy` (no camera, microphone, location or payment), `Cross-Origin-Opener-Policy`.
- **No third-party requests:** fonts are self-hosted; Better Auth telemetry is off; search engines are told not to index.

## Audit log

`audit_events` records sign-ins, failures, lockouts, sign-outs, password changes, admin resets, session revocations, NDA signatures, memorandum downloads and enquiries, with time, IP and browser. A database trigger makes it append-only: rows cannot be edited or deleted. Passwords, tokens and connection strings are never logged.

## Data in the database

- Neon requires TLS on every connection and encrypts stored data with AES-256.
- Secrets (`DATABASE_URL`, `BETTER_AUTH_SECRET`, demo passwords) live only in `.env.local` locally and in Vercel's encrypted environment variables. `.env*` files are git-ignored.

## Planned

- Email password reset (needs an email service).
- Two-step sign-in with an authenticator app.
- A least-privilege database user for the running app (read and write data, no schema changes).
