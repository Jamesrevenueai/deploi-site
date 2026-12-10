# Growth Employee add-on: recommended price

**My recommendation: $149 a month, as an add-on to any Store or Office plan.** That is the figure now in
`deploi-app/lib/pricing/catalog.json` → `growth.addOn`. It matches the audit price, so the 60-day credit equals exactly one month.

## What one customer costs us each month, once it's automated
The assumptions are a 50-page site crawled weekly (200 page reads a month), 8 prepared fixes, up to 10 review replies,
one monthly report, and 20 sampled AI-answer questions. Model prices are the Anthropic list prices from 2026-11, per
million tokens: Haiku 5.5 $0.10 in / $0.50 out (routine); Opus 5.5 $4 in / $20 out (content and planning).

| Item | How it's used | $/customer/month |
|---|---|---|
| Page reading and extraction (routine model) | 200 pages × ~3k tokens in / 300 out | 0.09 |
| Plan, fixes, monthly report (strong model) | 12 calls × 15k in / 3k out | 1.44 |
| Review-reply drafts (strong model) | 10 × 2k in / 400 out | 0.16 |
| AI-answer sampling | 20 questions; web search tool ($10 per 1,000) + tokens | 1.40 |
| PageSpeed Insights / CrUX | free API (25,000 queries a day with a key) | 0.00 |
| Crawling compute, database, email | Vercel functions, Postgres, Resend | 0.20 |
| **Infrastructure total** | | **≈ 3.30 (budget 5.00)** |
| Stripe fee on $149 | 2.9% + $0.30 | 4.62 |

**Gross margin once automated:** ($149 − $5 − $4.62) / $149 ≈ **93%**.
**Gross margin while hand-delivered** (about 1.5 hours of your time a month, at a $50/hour opportunity cost = $75):
($149 − $5 − $4.62 − $75) / $149 ≈ **43%**.

**Target:** at least 80% gross margin once the Growth Employee automates the kit. Until then, cap hand-delivered Growth
customers at about 10, so your evenings stay viable.

## Why not another price
- **$99:** it lowers the barrier, but while hand-delivered the margin is about 16% ($99 − $5 − $3.17 − $75), which is too thin to fund the build.
- **$199:** a better margin, but it costs more than the $79 Starter store plan it sits on, so few stores would add it at launch.
- **$149:** covers your time while hand-delivered, reaches over 90% once automated, and matches the audit, so "the audit is
  your first month" is easy to say.

## Two limits to remember
1. **The $100/month AI cap is platform-wide** (`AI_PLATFORM_MONTHLY_USD`, hard-coded ceiling, `lib/ai/config.ts`). At about $3.30
   of model spend per Growth customer, it covers roughly 25 Growth customers alongside the store agents. Raise the ceiling in
   code, deliberately, once you pass about 15.
2. **The audit itself** costs about 90 minutes of your time plus under $1 of model spend. The $149 pays for your time; the credit turns it into a first month.
