# Growth Audit: Deploi (worked example)

**Website:** https://getdeploi.com · **Audited:** 2026-11-29 · **Prepared by:** Deploi (support@getdeploi.com)

> This is the kit's worked example, run on our own live site, with real findings only. The evidence is in
> `evidence-getdeploi-2026-11-29/`. The live site at the time of the audit is the October build. The new site (PR #21) is
> not live yet, so where it already changes a finding, the finding says so. We don't promise rankings, leads or revenue.

## The short version
1. **Search engines and AI crawlers see one blank page.** Every address on getdeploi.com returns the same 2,687-byte page.
   Without JavaScript it shows 18 words, and every page says its real address is the home page. Fix: build a real HTML page for each route.
2. **The live pricing page contradicts the Shopify listing.** It shows "Pilot pricing — Office Starter $149/mo, Commerce
   Operations $299/mo", while the listing says Free. Fix: release the new site, which says "Free during launch".
3. **Searching for the domain doesn't find us.** A search for "getdeploi.com" returned no page from the domain, only
   similarly named companies. Fix: add schema, then verify the site in Google Search Console and submit the sitemap.

What's already working: on mobile, Lighthouse scores **97 performance, 100 accessibility, 100 best practices, 100 SEO**.
The largest content loads in 1.9 s, there is no layout shift, nothing scrolls sideways at 390 px, and every page links to
support@getdeploi.com.

---

## Findings

### 1. Google and AI crawlers see every page as the home page
**Impact:** High · **Effort:** half a day · **Who:** us (site code)

**What we found (evidence)**
- `/`, `/pricing`, `/support` and `/growth-audit` return byte-identical HTML: same md5 `25cc5bd6…`, 2,687 bytes
  (`raw-html-every-route.html`).
- That HTML has `<link rel="canonical" href="https://getdeploi.com/">` and 18 words of visible text, so any crawler that does
  not run JavaScript sees a near-empty page that names the home page as its address.
- Even after JavaScript runs, the **live** build keeps the home page's canonical on `/pricing`, `/office`, `/commerce` and
  `/support` (`rendered-pages-390.json`). The new build corrects the canonical after JavaScript runs (`src/hooks/useSeo.ts`), but
  the raw HTML still ships the home page's canonical.

**Why it matters**
Search engines may fold every page into the home page, so "/pricing" and "/office" never show up on their own. AI
assistants that read pages without running JavaScript get almost nothing to quote.

**The fix**
Generate one HTML file per route at build time, each with its own title, description, canonical and the page text.
Prerender the existing routes after `vite build`, then write `dist/<route>/index.html`. Per route, for example:
```html
<title>Pricing — Deploi</title>
<meta name="description" content="The Shopify app is free during launch. Office plans from $149 a month. A $149 Growth Audit with a 7-day delivery promise." />
<link rel="canonical" href="https://getdeploi.com/pricing" />
```

**What the Growth Employee would do each month**
Fetch every sitemap URL without JavaScript and flag any page whose title, canonical or text disappears.

### 2. The live pricing page says something different from the Shopify listing
**Impact:** High · **Effort:** done in code, ships with the release · **Who:** us

**What we found (evidence)**
The live `/pricing` page has the description "Pilot pricing — Office Starter $149/mo, Commerce Operations $299/mo, Business Workforce
fr…" and the h1 "Simple monthly plans for the pilot." (`rendered-pages-390.json`). The Shopify listing says **Free**, and
the price catalog has no plans by those names.

**Why it matters**
Shopify reviewers compare the listing with the website. Visitors see prices that no longer exist.

**The fix**
Release the new site. Its pricing page reads "Free during launch" for the Shopify app and shows the current Office plans and the
$149 audit, all from `deploi-app/lib/pricing/catalog.json` (commit `6b98162`).

**What the Growth Employee would do each month**
Compare every price on the site with the billing catalog and the app listing, and flag any difference.

### 3. Searching for our own domain finds other companies
**Impact:** Medium · **Effort:** 1 hour · **Who:** you (Search Console) and us (schema)

**What we found (evidence)**
A web search for `getdeploi.com` on 2026-11-29 returned no page from getdeploi.com. It returned deeploi.io, Diploi
(diploi.com), Deploily, and a directory listing for a different "Deploi" that does background checks (saasbrowser.com).

**Why it matters**
People and AI assistants that hear "Deploi" may land on another company.

**The fix**
1. Google Search Console: add the property `getdeploi.com` (DNS TXT at Squarespace), then submit `https://getdeploi.com/sitemap.xml`.
2. Add Organization schema to every page's HTML:
```html
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"Organization","name":"Deploi","url":"https://getdeploi.com","logo":"https://getdeploi.com/og.png","email":"support@getdeploi.com","description":"AI agents that run the routine work of a store or a service business, with your approval and proof of every change."}
</script>
```
3. Use the same name, "Deploi", and the same one-line description on the Shopify listing, LinkedIn and any directory.

**What the Growth Employee would do each month**
Re-run the brand searches and report which sites rank for the name.

### 4. No structured data
**Impact:** Medium · **Effort:** 30 minutes · **Who:** us

**What we found (evidence)**
There are 0 `application/ld+json` blocks on any audited page, before or after JavaScript (`rendered-pages-390.json`, `"ld": 0`).

**The fix**
Add the Organization block above. Once the Shopify listing is live, add this to `/commerce`:
```html
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"SoftwareApplication","name":"Deploi","applicationCategory":"BusinessApplication","operatingSystem":"Web, Shopify","offers":{"@type":"Offer","price":"0","priceCurrency":"USD","description":"Free during launch"}}
</script>
```

### 5. Pages that don't exist answer "200 OK"
**Impact:** Low · **Effort:** 30 minutes · **Who:** us

**What we found (evidence)**
`/does-not-exist` returns HTTP **200**, with the title "Page not found" (`rendered-pages-390.json`).

**Why it matters**
Search engines can index broken links as real pages (a "soft 404").

**The fix**
In `vercel.json`, rewrite only the known routes to their prerendered HTML, and serve `404.html` with status 404 for
everything else.

### 6. The home page title is 99 characters
**Impact:** Low · **Effort:** 5 minutes

**What we found (evidence)**
The title is "Deploi — Your business has unfinished work. Deploi finds it, handles it, and shows you what got done.", which is 99
characters. Search results cut it at about 60.

**The fix (ready to paste)**
`Deploi — AI agents that run your store and office` (49 characters)

### 7. The sitemap is missing new pages
**Impact:** Low · **Effort:** 10 minutes

**What we found (evidence)**
`sitemap.xml` lists 14 URLs, including `/signup`. It does not list `/growth-audit` (new) or `/service-businesses`
(behind a flag).

**The fix**
Add `/growth-audit`. Leave out `/signup`, which is a sign-in redirect with nothing to index.

### Checked and fine
- **Speed and mobile:** Lighthouse mobile scored 97 / 100 / 100 / 100. FCP and LCP are 1.9 s, TBT 120 ms, CLS 0, and the page weighs 126 KiB.
  The one improvement is about 29 KiB of unused JavaScript (`lighthouse-mobile-summary.json`). The PageSpeed Insights API was
  rate-limited (HTTP 429) from this network, so Lighthouse 12.6.0 was run locally with the same engine.
- **Contact and calls to action:** every audited page has "Sign up" and "Contact" buttons and a `mailto:support@getdeploi.com`
  link. There is no phone number, which is fine for software.
- **robots.txt:** allows everything and points to the sitemap.
- **Google Business Profile:** not applicable. Deploi is online software with no storefront or service area.
- **Reviews:** none yet. This is expected before the Shopify listing goes live. After approval, ask the first five merchants for a review.

## AI answers, sampled
Sampled on 2026-11-29 with one web-search tool (the search that AI assistants with browsing read). Answers vary from person
to person and from day to day. **This is an observation, not a ranking.** ChatGPT and Google AI Overviews were not sampled in
this run. Sample them by hand with the same three questions.

| Question | Tool | Deploi mentioned? | Who was mentioned | Sources cited |
|---|---|---|---|---|
| Deploi AI agents for Shopify stores | web search | no | Shopify's own assistant, Gorgias, Fin | shopify.com, salesmate.io, fueler.io, wix.com, alby.com |
| getdeploi.com | web search | no | Deeploi, Diploi, Deploily, another "Deploi" | saasbrowser.com, deeploi.io, producthunt.com, linkedin.com |
| AI agent that stops Shopify overselling and drafts supplier restock emails | web search | no | Carly, Gravity, n8n templates, Prediko | usecarly.com, gravity.fast, n8n.io, prediko.io |

## Our next 30 days
| Week | Do this | Time |
|---|---|---|
| 1 | Release the new site (finding 2); add Organization schema (3, 4); shorten the title (6) | 1 h after release |
| 2 | Prerender one HTML file per route with its own canonical (1); real 404 status (5) | half a day |
| 3 | Search Console: verify, submit the sitemap; update the sitemap (7) | 30 min |
| 4 | Re-run Lighthouse, the raw-HTML check and the three searches; compare with this report | 20 min |

## Keep it going: the Growth Employee
For a customer, this section offers the add-on at $149 a month, with our team delivering it by hand while it is in
development, plus the 60-day credit for the audit fee (see `REPORT_TEMPLATE.md`).

*Deploi · <business address> · support@getdeploi.com*
