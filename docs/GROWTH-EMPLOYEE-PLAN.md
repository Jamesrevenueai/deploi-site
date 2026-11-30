# Growth employee v1: plan (not built)

**Goal:** automate `docs/growth-audit/CHECKLIST.md` steps 1, 2, 4, 5 and 7 for one website.
- It drafts fixes, applies nothing without approval, and verifies after any approved change.
- Steps 3 (Google Business Profile, reviews) and 6 (AI answers) stay manual in v1. GBP needs Google's API access approval. Consumer AI answers have no free, reliable source (assessment §11, §D).

**Status:** plan only. Start after Sections 3–6 of the 2026-11-29 brief are delivered.

## What it reuses (nothing duplicated)

| Need | Existing piece |
|---|---|
| SSRF-safe fetching, redirects, byte and time caps | `deploi-app/lib/net/safe-fetch.ts`, `lib/net/outbound.ts` (new purpose `growth_site`, same rules as `competitor_public`) |
| robots.txt, politeness | `lib/competitors/robots.ts`, `lib/competitors/fetch.ts` (`PoliteFetcher`) |
| Model calls with the $100 platform cap | `lib/ai/gateway.ts` `aiComplete` (routine = extraction, complex = drafting replacement text) |
| Opportunities, cases, the command center | `lib/discovery/registry.ts`: add `detectors/growth-*.ts` |
| Approval Mode, forced approval for regulated tenants | `lib/autonomy/*`, `lib/compliance/regulated.ts` (Growth sites inherit the org's class) |
| Connections UI, health | `lib/integrations/registry.ts`: add `website` (read-only) and later `wordpress` |
| Billing and entitlements | `lib/pricing/catalog.json` `growth.addOn`; `lib/billing/*` (Stripe) for non-Shopify buyers. Shopify Billing for Shopify merchants after the paid Store plans go live |
| Jobs and schedule | `lib/jobs/queue.ts`; weekly crawl via the existing `/api/cron/jobs` |
| Audit trail, undo | `lib/engine/audit.ts`, `lib/undo/*` |

## New files

| File | What |
|---|---|
| `deploi-app/lib/growth/crawl.ts` | Sitemap-first crawl, at most 25 pages (plan limit), HTML only, content hash for incremental re-crawl, never submits forms, skips `/login`, `/portal`, `/patient`, `/account` |
| `deploi-app/lib/growth/checks.ts` | Pure checks from the kit: title (missing, duplicate, over 60 characters), meta description, H1, canonical (wrong target, raw vs rendered), JSON-LD presence, favicon, robots and sitemap, `tel:` link, contact form present, service and location page coverage |
| `deploi-app/lib/growth/psi.ts` | PageSpeed Insights v5 with a server key (`PSI_API_KEY`); on 429, mark "speed not checked" (never guess) |
| `deploi-app/lib/growth/drafts.ts` | For each finding, a fix drafted through `aiComplete({ tier: 'complex' })` from **verified business facts only** (inferred facts are shown as "confirm?") |
| `deploi-app/lib/growth/verify.ts` | After an approved change (v1: the owner makes it, then clicks "I changed it"), re-fetch the URL and compare the field. Verified / not found / changed differently |
| `deploi-app/lib/discovery/detectors/growth-site.ts` | Turns check results into cases with evidence |
| `deploi-app/app/api/growth/*` | Start a check, list findings, mark done, re-verify (merchant API, RBAC `settings`) |
| `deploi-app/components/growth/*` | Findings list and the finding detail (evidence, why, exact fix, Approve/Done) inside the existing Command center |
| `deploi-app/tests/growth/*.test.ts` | SSRF and redirect refusals, robots, page cap, every check against fixtures, the AI cost cap, regulated orgs forced to approval, verification states |
| `deploi-app/supabase/migrations/2026120x000068_growth.sql` + rollback | Tables below |

**v2 (after v1 is paid for):** a WordPress write connector (Application Passwords) so approved title and description fixes are applied and verified by Deploi itself. Also a Search Console read connector (needs Google OAuth verification).

## Schema (migration 068)

- **`growth_sites`**: `id`, `org_id` (RLS), `origin` (unique per org), `verified_owner` boolean, `status`, `created_at`.
- **`growth_pages`**: `site_id`, `url`, `fetched_at`, `http_status`, `content_hash`, `title`, `meta_description`, `h1` text[], `canonical`, `jsonld_types` text[], `has_tel`, `has_form`. Unique (`site_id`, `url`).
- **`growth_checks`**: `id`, `site_id`, `started_at`, `finished_at`, `pages`, `psi` jsonb (scores, fetched_at, or the 429 reason), `cost_usd`.
- **`business_facts`**: `org_id`, `key`, `value`, `source` (`owner` | `website` | `inferred`), `verified_by`, `verified_at`. Only `owner`-verified facts may appear in a drafted fix.
- **Findings reuse the existing cases table** (`lib/discovery`), with `kind = 'growth.*'` and evidence jsonb. There is no new findings table.

## Estimate (founder evenings, about 2–3 hours each, directing Claude Code)

| Step | Evenings |
|---|---|
| Migration 068, crawl with safe-fetch and robots, page cap, tests | 2 |
| The checks against fixtures, tests | 2 |
| PSI key, the findings UI in the command center | 2 |
| Drafted fixes through the AI gateway, business-fact verification step | 1–2 |
| Owner-done verification, weekly schedule, add-on entitlement (Stripe price), preview run on 3 real sites | 2 |
| **Total for v1** | **9–10 evenings** (about 2½ weeks at 4 a week) |

## Cost per audit to run (estimate, one site, 25 pages)

| Item | Cost |
|---|---|
| Crawl (25 HTML fetches inside a Vercel function) | about $0; inside the existing plan, no external fee |
| PageSpeed Insights (with a free API key) | $0 (Google's free quota; exact quota not verified this session) |
| Extraction and classification: 25 pages × ~3k tokens in, Haiku 5.5 at $0.10 / $0.50 per million tokens | about $0.01 |
| Drafted fixes: ~10 findings × (~4k in + ~2k out including thinking), Opus 5.5 at $4 / $20 per million | about $0.56 |
| **Per audit** | **about $0.60** |
| **Per Growth customer per month** (4 weekly re-checks; incremental crawl; only new findings drafted) | **about $1–2.50** |

**At the $100 platform cap**, model spend supports roughly 40–100 Growth customers a month before the cap must be raised. Raising it is a code change you approve: `PLATFORM_AI_HARD_CAP_USD`.
