# Growth Employee v0: plan (not built)

Section 7 of the 2026-11-29 brief. This is the smallest employee that automates `docs/growth-audit/CHECKLIST.md` for
one customer website: crawl → checks → opportunities → approval-gated fixes → verification. It reuses what already
exists. **Nothing here is built yet**; it starts after Sections 3–6 are delivered.

## What it does (v0)
1. **Crawl:** a lightweight HTTP crawler of the customer's public site. It follows robots.txt and the sitemap, takes at most
   50 pages, reads no JavaScript, and fetches each page twice: once as raw HTML and once rendered, only when the raw text is
   under 100 words (the finding 1 case).
2. **Checks:** the free-tool checks from the checklist:
   - titles and descriptions (length, duplicates);
   - canonical (self, or someone else's);
   - h1 count;
   - schema types;
   - status codes, including soft 404s;
   - sitemap coverage;
   - `tel:` and `mailto:` links and calls to action;
   - PageSpeed Insights / CrUX for the home page and the top 3 pages.
3. **Opportunities:** each failed check becomes an opportunity with evidence, why it matters and the exact fix. The routine
   model extracts; the strong model writes the paste-ready text. Both go through `aiComplete`, under the $100 platform cap.
4. **Fixes, approval-gated:** v0 never writes to the customer's site. It prepares the fix (text, a schema block, a step list)
   for the owner's approval, and the owner or their web person applies it. Regulated organizations are already locked to
   Approval Mode. Healthcare is excluded from Growth until its rules are tested (C7).
5. **Verification:** after the owner marks a fix done, it re-fetches the public URL and diffs the field. The proof is the
   before and after values. IndexNow reports only "accepted", never "indexed".
6. **Report:** once a month, from `REPORT_TEMPLATE.md`. The AI-answer section stays a labelled sample.

## Reuse (no new framework)
| Need | Existing piece |
|---|---|
| SSRF-safe fetch: public addresses only, a re-check of every resolved IP, size and time caps | `lib/net/safe-fetch.ts` (used by Competitor Watcher) |
| robots.txt | `lib/competitors/robots.ts` (`robotsFromResponse`, `robotsAllows`) |
| Model calls, budgets, the $100 cap | `lib/ai/gateway.ts` `aiComplete` (routine/complex tiers) |
| Connector registry and health | `lib/integrations/registry.ts`, `health.ts` (add a `website` platform) |
| Approval Mode, money/regulated locks | `lib/autonomy/*`, `lib/compliance/industry.ts`, `lib/engine/authorize.ts` |
| Cases, Needs you / Done with proof | `lib/events/loop.ts` `runAgentLoop` (detect → mode → act → verify → proof) |
| Billing and gating | `lib/pricing/catalog.json` `growth.addOn`, `lib/billing/v2.ts` (Stripe add-on line), `lib/plans/entitlements.ts` |
| Jobs and schedules | the existing job queue and the 15-minute sweep (`lib/jobs/*`) |

## Files
**New**
- `lib/growth/crawl.ts`: the sitemap, robots, BFS up to 50 pages, raw and rendered text, content hash.
- `lib/growth/checks.ts`: pure functions, one per checklist item, each returning `{ ok, evidence }`.
- `lib/growth/psi.ts`: the PageSpeed Insights / CrUX client, using the outbound purpose `psi` and the `PSI_API_KEY`
  environment variable (Google's free API).
- `lib/growth/opportunities.ts`: check → opportunity; the paste-ready fix comes from `aiComplete` (complex tier).
- `lib/growth/verify.ts`: re-fetch and diff the field.
- `lib/growth/agent.ts`: registers the Growth Employee loop (`runAgentLoop`), with a weekly crawl and a monthly report.
- `app/api/store/growth/*`: list the opportunities, mark one done, start a verification.
- `components/growth/GrowthScreen.tsx`: the opportunities list in the Command Center style.
- Tests: `tests/growth/{crawl,checks,opportunities,verify,agent}.test.ts`, with a local fixture site. SSRF cases: private IP,
  redirect to a private address, oversized body, and paths that look like patient portals.

**Changed**
- `lib/net/outbound.ts`: purposes `growth_site` (the customer's own domain only) and `psi`.
- `lib/integrations/registry.ts`: the `website` platform; the connection holds only the domain, after a DNS TXT or meta-tag
  ownership check.
- `lib/billing/v2.ts`: the Growth add-on as a Stripe subscription item (Office), or a Shopify usage line after approval.
- `lib/plans/entitlements.ts`: `growth: boolean`.

## Schema (migration 069, conceptual)
- `growth_sites`: `org_id`, `domain`, `verified_at`, `verify_method`, `last_crawl_at`, `status`.
- `growth_pages`: `site_id`, `url`, `status`, `title`, `description`, `canonical`, `h1_count`, `schema_types[]`,
  `words_raw`, `words_rendered`, `content_hash`, `fetched_at`.
- `growth_opportunities`: `site_id`, `check_key`, `page_url`, `impact`, `evidence` (jsonb), `fix_text`, `status`
  (open/approved/done/verified/dismissed), `case_id`, `verified_at`, `proof` (jsonb).
- `growth_reports`: `site_id`, `month`, `html`, `sent_at`.
- Row-level security as for the other org tables. No personal data columns: public pages only.

## Estimate (in your evening sessions)
| Piece | Sessions |
|---|---|
| Crawl + robots + SSRF tests on a fixture site | 2 |
| Checks + PSI client | 2 |
| Opportunities + fixes through the gateway | 1.5 |
| Verification + proof | 1 |
| Agent loop, API, screen | 2 |
| Billing add-on + entitlements | 1 |
| Monthly report + end-to-end on getdeploi.com | 1.5 |
| **Total** | **about 11 sessions** (about 3 weeks at 4 evenings a week) |

## What one automated audit would cost to run
About **$1.10** per audit: crawling 50 pages, the routine extraction ($0.02), 6–8 fixes written by the strong model
($0.80), and a 10-question AI-answer sample ($0.30). Monthly Growth service costs about $3.30 a month
(`docs/growth-audit/PRICING.md`). PageSpeed Insights is free with a key.
