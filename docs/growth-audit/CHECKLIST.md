# Growth Audit checklist (hand-delivered, free tools only)

For the $149 Deploi Growth Audit, delivered by you with Claude while the Growth employee is in development.

- **Time:** about 60–90 minutes per business.
- **Output:** fill `REPORT-TEMPLATE.md`. `EXAMPLE-getdeploi.com-2026-11-29.md` is a worked example.

**Before you start:**

- **Industry check.** If the business is healthcare, legal or financial, stop and refund. These are excluded for now (`docs/REGULATED-INDUSTRIES.md`).
- **Public information only.** Never ask for logins, patient or client data, or access to their accounts.
- **Write down the date and time of every check.** The report is a snapshot.

## 1. Speed and mobile (10 min)

| Check | Tool (free) | Record |
|---|---|---|
| Mobile and desktop scores | pagespeed.web.dev, or the PSI API with a free key | Performance, Accessibility, Best practices, SEO; LCP, CLS, TBT |
| Top 3 fixes | The same report, "Diagnostics" | The exact audit name and the estimated saving |
| Real-user data | The "Discover what your real users are experiencing" panel (CrUX) | Present or "not enough traffic" |

- **Lighthouse fallback.** Without a PSI key the shared keyless quota runs out often (HTTP 429). Run Lighthouse locally instead: Chrome DevTools → Lighthouse, or `npx lighthouse <url>`. Say which one you used.

## 2. Search basics (15 min)

For the homepage and up to 10 key pages (services, locations, pricing, contact):

| Check | How | What counts as a finding |
|---|---|---|
| Title | View source, and the rendered page | Missing, duplicated across pages, or over ~60 characters (cut off in results) |
| Meta description | Same | Missing, duplicated, or not describing the page |
| One clear H1 per page | Rendered page | Missing, more than one, or generic ("Welcome") |
| Canonical | View source **and** the rendered page | Points to another page (common on single-page apps) |
| Raw HTML vs rendered | `curl -s <url>` vs the browser | Raw HTML is an empty shell. Crawlers that don't run JavaScript see nothing |
| Structured data | search.google.com/test/rich-results, or view source for `application/ld+json` | No Organization / LocalBusiness / Product data |
| robots.txt and sitemap.xml | `/robots.txt`, `/sitemap.xml` | Missing, blocking important pages, or listing pages that 404 |
| Favicon | `/favicon.ico` and the `<link rel="icon">` | 404 (shows a blank tab icon in some places) |

For each finding, **write the replacement text** (title, description, H1, JSON-LD block). Don't just say "improve".

## 3. Getting found locally (15 min)

| Check | How | Record |
|---|---|---|
| Google Business Profile exists and is claimed | Search "<business name> <city>" in Google Maps | Present / not found / unclaimed ("Own this business?") |
| Name, address, phone match the website | Compare the profile with the website footer and contact page | Every mismatch, exactly |
| Hours, categories, services, photos | The profile | Missing or outdated fields |
| Reviews | Count, average, newest date | Numbers, as seen on the date |
| Review replies | Last 10 reviews | How many have an owner reply. Draft 2 replies as examples. **Never invent reviews or ask for fake ones** |

## 4. Contact and calls to action (10 min)

| Check | Record |
|---|---|
| Phone number visible on mobile without scrolling, tap-to-call (`tel:` link) | yes / no |
| Contact form works (submit a test with "TEST — please ignore") | Submitted / error. Note the confirmation shown |
| One clear next step per page (book, call, quote) | The CTA text on each key page |
| Business email on its own domain | yes / no (a free-mail address costs trust) |

## 5. Service and location pages (10 min)

| Check | Record |
|---|---|
| One page per main service | List the services offered vs the pages that exist |
| Location or service-area pages | Which areas are served vs which have a page |
| Prices or "from" prices where the business is happy to share them | Present / missing (only recommend, never invent a price) |
| FAQ answering what customers ask | Present / missing. List 5 real questions from reviews or the business |

## 6. AI answers: a sampled observation, NOT a ranking (10 min)

1. Write 5 questions a real customer would ask, e.g. "Who repairs air conditioners in <city>?" or "How much does roof replacement cost in <city>?"
2. Ask each one in **ChatGPT**, **Perplexity** and **Google** (AI Overview, if shown). Logged out, or in a fresh chat.
3. Record for each: platform, exact question, date and time, location, whether the business is named, who is named instead, and the sources cited. Take a screenshot.
4. In the report, call it **"a sampled observation on <date>"**. Never call it a score, a ranking or a prediction. Answers change daily and differ per person.

## 7. Prioritise (10 min)

Pick the **five** fixes with the best value for the least effort. Rank by:
- (a) does it block customers from contacting them;
- (b) does it hide them from search;
- (c) effort.

Every fix gets the exact text or setting.

## Never

- Guarantee rankings, leads, revenue or AI mentions.
- Report anything you didn't observe. Every finding has evidence: a URL, a screenshot, a number with its date.
- Log in to the customer's accounts, or ask for passwords.
- Collect or include patient, client or customer personal data.
