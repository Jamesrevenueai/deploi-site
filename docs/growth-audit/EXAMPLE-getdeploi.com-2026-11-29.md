# Growth Audit: Deploi (worked example)

**Website:** https://getdeploi.com
**Checked:** 2026-11-29, 14:40–14:55 UTC
**Prepared by:** Deploi, as the worked example for the audit kit (an internal check of our own site, not a customer result)

> A snapshot of what we observed on the date above, from public information only. It does not promise rankings,
> leads or revenue.

**Tools used:**
- `curl`, for the raw HTML exactly as a crawler that doesn't run JavaScript receives it.
- Chromium (Playwright), for the rendered pages.
- Lighthouse 12.8.2, run locally with mobile and desktop presets. PageSpeed Insights' keyless API answered `429 Quota exceeded` for both runs, so Lighthouse was run directly; it is the same engine.

**Not checked in this example, and why:**
- **Google Business Profile, reviews:** these need a person searching Google Maps in a browser.
- **AI answers:** these need a person asking ChatGPT, Perplexity and Google by hand.
- Both are steps 3 and 6 of the checklist. They are left open below rather than guessed.

## Summary in one minute

- **What's working:** the site is fast and clean.
  - Lighthouse mobile: Performance 98, Accessibility 100, Best practices 100, SEO 100 (LCP 1.8 s, CLS 0, TBT 90 ms).
  - Desktop: 100 in all four (LCP 0.5 s).
  - HTTPS with HSTS. robots.txt allows everything and points to a sitemap listing 14 pages.
- **What's costing us visibility:** to anything that reads the HTML without running JavaScript, every page looks like the homepage. Every page also currently tells search engines that it *is* the homepage.
- **Do these five first:** see the end.

## Findings

### 1. Every page tells search engines it is the homepage

| | |
|---|---|
| **What we found** | The canonical tag on `/pricing`, `/commerce` and `/contact` is `https://getdeploi.com/`, both in the raw HTML and after the page renders |
| **Evidence** | Rendered in Chromium on 2026-11-29: `/pricing` → `canonical: https://getdeploi.com/`; the same on `/commerce` and `/contact`. The raw HTML is byte-identical for `/` and `/pricing` (2,687 bytes) |
| **Why it matters** | A canonical tag says "this page is a copy of that one". Search engines may then show only the homepage and drop the pricing, Commerce and contact pages from results |
| **The exact fix** | **Done in the pending release** (branch `claude/inspiring-pascal-wjvgom`). The static canonical is removed from `index.html`, and each route sets its own (`src/hooks/useSeo.ts`). **Verify after the ship:** `/pricing` should render `<link rel="canonical" href="https://getdeploi.com/pricing">` |
| **Effort** | Done; 2 minutes to verify |
| **What the Growth employee would do, ongoing** | Check each page's canonical every week and draft a fix when one points elsewhere |

### 2. Crawlers that don't run JavaScript see an empty page

| | |
|---|---|
| **What we found** | The served HTML for every route is the same shell. It has the homepage title and description, an empty `<div id="root">`, no H1 and no body text |
| **Evidence** | `curl -s https://getdeploi.com/pricing` on 2026-11-29: 2,687 bytes, identical to `/`. `<div id="root">` is empty |
| **Why it matters** | Google renders JavaScript, which is why Lighthouse SEO is 100. Some other crawlers and link previews read the HTML only, and see the homepage text for every page. We don't know which AI crawlers render JavaScript, so this is a risk, not a measured loss |
| **The exact fix** | Prerender the 14 sitemap routes to static HTML at build time, e.g. a Vite prerender step that writes `dist/<route>/index.html` with each page's title, description, canonical and content |
| **Effort** | One evening session |
| **What the Growth employee would do, ongoing** | Fetch each sitemap URL as a non-JavaScript client every week and report pages whose raw HTML lacks their own title and H1 |

### 3. The live pricing page shows old prices

| | |
|---|---|
| **What we found** | The rendered `/pricing` description reads "Pilot pricing — Office Starter $149/mo, Commerce Operations $299/mo, Business Workforce from $499/mo". The H1 is "Simple monthly plans for the pilot." |
| **Evidence** | Rendered in Chromium, 2026-11-29 |
| **Why it matters** | It doesn't match the current catalog (Shopify app free during launch; Office $149/$349/$799; Growth Audit $149). Visitors see one price and the app shows another |
| **The exact fix** | **Done in the pending release:** `/pricing` reads from `deploi-app/lib/pricing/catalog.json`. Verify after the ship |
| **Effort** | Done; verify |
| **What the Growth employee would do, ongoing** | Compare the published prices with the catalog weekly |

### 4. The homepage title is 98 characters

| | |
|---|---|
| **What we found** | `Deploi — Your business has unfinished work. Deploi finds it, handles it, and shows you what got done.` (98 characters) |
| **Evidence** | Raw and rendered `<title>`, 2026-11-29 |
| **Why it matters** | Search results usually cut titles at about 60 characters, so people see "Deploi — Your business has unfinished work. Deploi finds…" and not what Deploi does |
| **The exact fix** | `<title>Deploi · AI employees for Shopify stores and small businesses</title>` (61 characters). Shorter option: `Deploi · AI agents that fix your store and follow up` (52) |
| **Effort** | 5 minutes |
| **What the Growth employee would do, ongoing** | Flag titles over 60 characters and draft a shorter one for approval |

### 5. No structured data

| | |
|---|---|
| **What we found** | No `application/ld+json` block on any of the 4 pages checked |
| **Evidence** | Rendered DOM count `0` on `/`, `/pricing`, `/commerce`, `/contact` |
| **Why it matters** | Structured data tells search engines and assistants plainly who the business is, what it sells and how to reach it |
| **The exact fix** | Add to `index.html` `<head>` (replace the address placeholder with the registered address before publishing):<br>`<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Deploi","url":"https://getdeploi.com","email":"support@getdeploi.com","logo":"https://getdeploi.com/favicon.svg"}</script>` |
| **Effort** | 10 minutes |
| **What the Growth employee would do, ongoing** | Check the structured data still validates after each site change |

### 6. Small items

- **`/favicon.ico` returns 404.** The SVG icon `/favicon.svg` works in browsers that read `<link rel="icon">`. Some tools and older clients request `/favicon.ico`. Fix: add a `favicon.ico` to `public/`. (5 minutes)
- **No phone number** on the four pages checked; only `support@getdeploi.com`. That's fine for software sold online. Note it only if buyers ask to call.
- **No `/llms.txt`** (404). It is an emerging, optional convention, and no search engine or assistant is known to require it. Low priority.

## AI answers: not sampled in this example

To be done by hand (checklist step 6) with questions such as:
- "What AI tools fix Shopify inventory problems automatically?"
- "AI agent that follows up missed calls for HVAC companies"

Record the platform, question, date and time, whether Deploi is named, who is named instead, and the sources.

## Google Business Profile and reviews: not checked in this example

These need a person in Google Maps (checklist step 3). For a software company with no storefront, a profile may not apply; record "not applicable" if so.

## Our first five fixes

1. Verify the per-page canonical after the ship (finding 1): 2 minutes
2. Shorten the homepage title (finding 4): 5 minutes
3. Add Organization structured data (finding 5): 10 minutes
4. Verify the live pricing page after the ship (finding 3): 2 minutes
5. Prerender the 14 sitemap routes (finding 2): one evening
