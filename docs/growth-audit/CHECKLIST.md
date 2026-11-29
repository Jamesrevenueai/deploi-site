# Growth Audit checklist (free tools only)

You deliver the $149 Deploi Growth Audit by hand, with Claude doing the reading and drafting. Budget about 90 minutes per
audit. Every finding needs **evidence** (a number, a screenshot or the exact text you saw). If you can't show it, don't
claim it. Never promise rankings, leads or revenue.

**Before you start**
- The customer paid. The Stripe receipt is in the Stripe dashboard → Payments.
- The industry is not healthcare, legal or financial. The form and the API already refuse these; if one slips through,
  refund it and write back with the not-available text.
- Use only public information. Never log in to the customer's accounts, submit their forms, or open a patient or client portal.
- Make a folder for the audit, named `<business>-<YYYY-MM-DD>/`. Save every screenshot and export in it.

## 1. Speed and mobile (about 15 minutes)
| Step | Tool | What to record |
|---|---|---|
| 1.1 | **PageSpeed Insights**: pagespeed.web.dev → the home page, then the main service page | The Mobile Performance score, LCP, INP and CLS. Also note whether "Discover what your real users are experiencing" shows field data (CrUX) or "No data" |
| 1.2 | The same report, Desktop tab | The Performance score |
| 1.3 | **Lighthouse** (Chrome → DevTools → Lighthouse → Mobile), if PSI is rate-limited | The four category scores |
| 1.4 | Your phone, or DevTools device mode at 390 px wide | Whether the page scrolls sideways, whether tap targets are big enough, whether the phone number can be tapped |

A finding needs at least one of: LCP over 2.5 s, CLS over 0.1, INP over 200 ms, mobile Performance under 50, or sideways scroll.

## 2. Google Business Profile (about 15 minutes)
| Step | Tool | What to record |
|---|---|---|
| 2.1 | Google Search and Maps: "<business name> <city>" | Whether a profile shows, and its exact name, category, hours, phone and website |
| 2.2 | The profile, compared with the website | Any mismatch in name, address, phone or hours (screenshot both) |
| 2.3 | The profile's Photos, Services/Products and Q&A | Whether each is empty, and the date of the newest photo |
| 2.4 | **Not applicable** for online-only businesses without a service area | Write "Not applicable" and skip |

## 3. Titles, descriptions and schema (about 15 minutes)
| Step | Tool | What to record |
|---|---|---|
| 3.1 | View source (Ctrl+U) of the home page and 3 key pages | The `<title>` (length; keep it at 60 characters or fewer), `meta description` (about 150 characters), `link rel=canonical` and the number of `<h1>` tags |
| 3.2 | `curl -s <url> \| wc -c` and the text with JavaScript off (DevTools → Settings → Disable JavaScript) | Whether the page shows its words without JavaScript. Many AI crawlers do not run JavaScript |
| 3.3 | **Schema Markup Validator** (validator.schema.org) and **Rich Results Test** | The schema types found (LocalBusiness, Organization, Product, Service, FAQPage), or "none" |
| 3.4 | `/robots.txt`, `/sitemap.xml` | Whether they exist, whether the sitemap lists the real pages, and whether robots blocks anything important |
| 3.5 | A made-up URL (`/this-page-does-not-exist`) | The HTTP status. It should be 404; a 200 is a "soft 404" |

## 4. Contact and call to action (about 10 minutes)
- Can someone call, book or ask for a quote from **every** page, on a phone, within one scroll? Count the clicks.
- Is the phone number a tap-to-call link (`tel:`)? Is the email a `mailto:` link?
- Does the main button say what happens next ("Book a visit", "Get a quote") rather than a generic "Submit"?
- Submit **nothing**. Just read the form: how many fields does it have, and are any of them unnecessary?

## 5. Reviews and replies (about 10 minutes)
- Google reviews: the count, the average rating, the date of the newest review, and how many of the last 10 have an owner reply.
- One other platform that matters for the trade (Yelp, Houzz, Angi, the Shopify App Store, TripAdvisor).
- Draft up to 3 replies to unanswered reviews, ready to paste. Keep them polite and specific, with no private details.

## 6. Service and location pages (about 10 minutes)
- List each service the business sells, and whether it has its own page, with its URL.
- List each town or area it serves, and whether there is a page or a clear service-area section.
- Note any service a competitor's page explains better. Name the competitor and give the URL.

## 7. AI answers, sampled (about 15 minutes)
**This is an observation, not a ranking.** AI answers change from person to person and from day to day. Label it in the
report exactly as: "Sampled on <date> with <tool>; answers vary and this is not a ranking."
- Write 5 questions a customer might ask, for example "best emergency plumber in <city>" or "who repairs <product> near <area>".
- Ask each one in 2 assistants, for example ChatGPT (signed out, or a fresh chat) and Google (look at the AI Overview, if one shows).
  Then run the same questions through a web search.
- For each question and tool, record whether the business is mentioned (yes or no), which competitors are named, and the
  sources that were cited.
- Never sample with the customer's account, and never paste the customer's private data into an assistant.

## 8. Write the report
Use `REPORT_TEMPLATE.md`. Put the top 3 findings first. Every finding gets: evidence, why it matters, the exact fix (with
text ready to paste where possible), and what the Growth Employee would do each month. End with the add-on offer and the
60-day credit. Send it within 7 days of payment, or refund the full $149.
