# Deploi assessment: product, engineering, connectors, money, competition

Date: 2026-11-29. The original read-only assessment (commit `adf48a8`) follows the update below, unchanged.

---

## Update 2026-11-29, evening: the founder's decisions, applied

This branch (`claude/inspiring-pascal-wjvgom`) now holds **PR #21 plus this work** (merge `1cee104`). **Nothing was merged to main, deployed, migrated on a hosted database, or changed in Vercel.**

### Decisions and where each one lives

| # | Decision | Done in code / docs | Evidence |
|---|---|---|---|
| 1 | Shopify app free; submit with 3 agents | Production app installs only `read_products, write_products, read_inventory, read_locations` (`LAUNCH_SCOPES`). Dev app keeps the full list for diagnostics. Listing: Pricing = Free, no protected scopes, 3 agents | `deploi-app/lib/connectors/shopify/config.ts`, `deploi-app/shopify.app.production.toml`, `deploi-app/docs/app-store/LISTING.md`, `docs/SHOPIFY_LISTING.md`; tests `tests/shopify/scopes.test.ts`, `tests/shopify/app-store-requirements.test.ts` |
| 2 | $149 Growth Audit, hand-delivered; regulated industries excluded | `/growth-audit` page: form, polite exclusion, Stripe Payment Link via `VITE_GROWTH_AUDIT_PAYMENT_LINK` (placeholder until you send it). Delivery kit in `docs/growth-audit/` | `src/pages/GrowthAudit.tsx`, `src/__tests__/growth-audit.test.tsx`; screenshots `proof/2026-11-29/site-growth-audit-*.png` |
| 3 | Anthropic, cheap and strong model, $100/month hard cap in code | `AI_PROVIDER=anthropic` (official SDK). Routine and complex models come from the environment (no model names in `lib/ai`, by an existing rule). **Platform cap `PLATFORM_AI_HARD_CAP_USD = 100`**: spend this UTC month across every organization, plus the call's worst case, must fit. Checked under a platform-wide advisory lock before the per-org lock, so concurrent calls cannot overspend. `AI_PLATFORM_MONTHLY_USD` can only lower it | commit `31c5c1b`; `deploi-app/lib/ai/{config,providers,gateway}.ts`; `tests/platform/ai-platform-cap.test.ts`: refused at the cap, worst-case refusal, concurrency, clamp |
| 4 | One catalog: Store $79/$199/$499; Growth as an add-on; Office unchanged | `catalog.json` gains `store.launch` (free during launch, 3 agents) and `growth` (add-on $49 "in development", audit $149). The site reads it. The in-app plan page already shows "Free during launch" (`components/team/PlanScreen.tsx:67,112`) | `deploi-app/lib/pricing/catalog.json`, `src/lib/pricing.ts`, `src/components/PricingSection.tsx`; screenshots `proof/2026-11-29/site-pricing-*.png` |
| 5 | Forced Approval Mode for healthcare/legal/financial; no patient data | Migration 067 adds `agencies.industry_class`. Enforced at every place an agent system decides to act alone (engine, central authorization, autonomy modes, pack loops, library auto-run). Office cannot be enabled for healthcare. Sign-up asks the industry | `deploi-app/lib/compliance/*`; `tests/compliance/regulated.test.ts` (8); `docs/REGULATED-INDUSTRIES.md` resolves all 11 conflicts |
| 6 | Keep the archived care tables 30 more days | `drop` now refuses before **2026-12-29** (`KEEP_UNTIL`). **Read-back:** `dropAllowedFrom(archived 2026-10-30)` = `2026-12-29` | `deploi-app/scripts/archive-care-tables.ts`; `deploi-app/docs/PRODUCTION-LAUNCH-2026-10-30.md` |
| 7 | QuickBooks and Outlook deferred; never in the listing | Removed from both listing drafts and the reviewer steps. A test fails if either name appears | `tests/shopify/app-store-requirements.test.ts` |

### Growth add-on price: recommendation **$49/month**, on top of any plan

- **Cost per Growth customer per month** (`docs/GROWTH-EMPLOYEE-PLAN.md`):
  - model about $1–2.50 (Haiku 5.5 extraction plus Opus 5.5 drafting, at the prices above);
  - crawl about $0;
  - PageSpeed Insights $0 with a free key;
  - Stripe 2.9% + 30¢ + 0.7% Billing ≈ $2.06 (DOCS-VERIFIED, original §D).
  - **Direct cost ≈ $3–4.50, so a gross margin of about 91–94%.** Target: ≥ 85% after support.
- **Why not $99 standalone:** Search Atlas's $99 Starter already does more on its own (original §F). As a $49 add-on to a Deploi plan it is an extra, not a head-on competitor.
- **The $100 platform cap** limits model spend to roughly 40–100 Growth customers. Raising it is your decision and a one-line code change.

### Production gate (Section 3): status 2026-11-29

| Check | Result | Evidence |
|---|---|---|
| E: `CREDENTIALS_ENCRYPTION_KEY` in Production | **PRESENT** (created 2026-11-24 01:39 UTC). Your confirmation that it was freshly generated is pending | Vercel env list (names and dates only), read 2026-11-29 |
| F: two exposed secrets rotated | **NOT CONFIRMED.** Dev-app secret fingerprint on dev.getdeploi.com = `0b74592c97` (length 38); expected `a56713f218` after step A | dev harness `secret-fingerprint`, 2026-11-29 |
| G: Resend DNS | **NOT MET.** `resend._domainkey.getdeploi.com` TXT resolves. `send.getdeploi.com` = CNAME `send.forge.rmta.net`. `agents.getdeploi.com` NXDOMAIN. The Preview Resend account lists 0 domains | dns.google, dev harness `resend-domains` |
| H: Anthropic key | **NOT SET** anywhere. Code ready (`31c5c1b`) | Vercel env list |
| J: Production Stripe keys | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` present on Production with `BILLING_MODE` deleted. Checklist J says delete them (no Stripe code is used at launch) | Vercel env list |
| `AUTH_MODE` / `ALLOW_DEV_LOGIN` on Production | **ABSENT** ✓ | Vercel env list |
| AI cap enforced in code, with a test | **PASS** | `tests/platform/ai-platform-cap.test.ts` |
| Pending production migrations | **Cannot list yet.** This session's Supabase token is rejected ("Invalid access token", also after you re-saved it). Expected pending, per the repo: 058–067 (ledger at 21 on 2026-10-30; 058–066 per `docs/FINISH_LEDGER.md` §11; plus 067 from this run). Applied only after you confirm | `api.supabase.com` response |
| Rollback targets | app `dpl_9B3Xf6FmBfnvBqNVhqPBQywDPvYd` (READY, main @ e7d2b6c); site `dpl_3VocEzdHgSm9a1w6Eghmdiiogri3` (READY, 9441dff) | Vercel deployments, read 2026-11-29 |

**Verdict: gate checks do NOT pass yet.** E (confirmation), F, G, H and J are clicks in `docs/FOUNDER_CHECKLIST.md`.

### Capability buckets, recounted

| Bucket | Before | Now | What moved |
|---|---|---|---|
| Already functional | 17 | **19** | + regulated-tenant lock, + one price catalog with pricing-page consistency |
| Requires minor development | 10 | **8** | − those two |
| Requires substantial development | 8 | 8 | |
| Requires external approval | 7 | 7 | |
| Requires paid infrastructure | 5 | 5 | the production model is built and capped, but needs the paid key |
| Requires human-assisted delivery | 5 | 5 | the $149 audit now has its kit |
| Not currently feasible | 5 | 5 | |

---

## How to read this

- **Evidence labels.** Every claim carries one:
  - **REPO**: a file and line in this repository, or a command run this session.
  - **DOCS-VERIFIED**: a URL fetched this session by a research sub-agent. It read the pages through a summarizer, and I did not read the raw pages myself, so re-check any price before you quote it publicly.
  - **UNVERIFIED**: memory, or a page that could not be fetched.
- **External access.** Most external docs were reachable. These were not:
  - Vercel's API refused this session's project lookups (`404 Project not found`: no team scope). Production state therefore comes from the repo's own 2026-11-22 ledger and was **not re-verified today**.
  - The Shopify App Store search pages did not load.
- **What "the repo" means here: `main` is not the product.**
  - `main` is `e7d2b6c` (2026-10-30). REPO: `git log main`.
  - The current product is on **`claude/tender-pascal-0fax6x` @ `da1beea` (2026-11-25)**: 231 commits ahead of main, PR #21 (draft), not merged.
  - It contains every other active branch except `claude/overnight-automation-tasks-8f1257`. REPO: `git merge-base --is-ancestor` for each branch, run this session.
  - Every path below is on that branch unless it says `main:`. It was inspected read-only in a worktree in the session scratchpad.
- **Size of the newest branch:**
  - 44,490 lines of TypeScript in `deploi-app/lib`, plus 18,854 in `app/` and `components/`.
  - 63 migrations, 190 unit-test files (about 1,571 `it(`/`test(` cases by grep), 20 e2e specs.
  - REPO: `wc`/`find`/`grep` run this session.
- **Test results are not re-run.** The latest recorded run is 1,383/1,383 unit and 76/76 e2e (REPO: `docs/FINISH_LEDGER.md` §12). This session did not re-run them, because there is no Postgres here and the run is read-only.
- **Sections A, C and H are complete.** B, D, E, F and G are complete within the scope rules you set.

---

# A. Current product assessment

## A1. What Deploi is today

Deploi today is two "workspaces" on one platform:

- **Store**: Shopify agents, and the launch product.
  - REPO: `deploi-app/lib/app/feeds.ts:277` `commandCenter(actor, workspace)`.
  - The Store/Office switch is in the AppShell (commit `2207f5d`).
- **Office**: service-business agents, flagged off.

It is already an "AI workforce" architecture with departments. The brief's "Growth department" would be a **third workspace on the same spine**, not a new platform.

| Area | State | Evidence |
|---|---|---|
| Multi-tenant orgs, RLS on every table | Functional | REPO: `deploi-app/README.md` "Safety"; `tests/db/rls.test.ts`, `tests/merchant/isolation.test.ts` |
| Auth | Supabase magic link, rate-limited; production refuses dev sign-in | REPO: `app/login/actions.ts:56-57`; `lib/auth-guard.ts`; `tests/security/production-auth.test.ts` |
| Self-serve sign-up: a new account creates its own org; it cannot pick a role or org (F-02 hotfix) | Functional | REPO: `lib/platform/signup.ts:1-30`; `app/start/actions.ts:11`; `docs/HOTFIX-F02.md` |
| RBAC, members, invites, deletion, retention, data export | Functional | REPO: `lib/platform/{rbac,members,invites,deletion,retention}.ts`; `lib/privacy/exports.ts` |
| Agent creation: plain English becomes a structured, versioned policy. "Fix my store" grants nothing | Functional | REPO: `lib/agents/parse.ts`, `lib/agents/policy.ts`; `deploi-app/docs/HOW-AGENTS-WORK.md` |
| Three permission levels: drafts only, after approval, without asking within limits (end date ≤ 1 year). Widening needs a new grant | Functional | REPO: `lib/agents/policy.ts`, `lib/engine/approve.ts`; `tests/merchant/platform.test.ts` |
| Per-org action modes ("How your agents act"); money actions held | Functional | REPO: `lib/autonomy/settings.ts:1-30`, `lib/autonomy/index.ts` (`isMoneyAction`) |
| Correction engine: detect, evidence, proposal, approval or grant, recheck, write, fresh-read verify, audit | Functional | REPO: `lib/engine/{scan,proposals,execute,outcomes}.ts`; `deploi-app/docs/PRODUCT-BRIEF.md` "Correction engine" |
| Command center, Needs you, Done with proof | Functional (UI), on branch | REPO: `app/api/app/command-center/route.ts:14`; `e2e/work.spec.ts` |
| Work log and audit trail | Functional | REPO: `lib/agents/worklog.ts`; `lib/engine/audit.ts`; `/staff/audit` |
| Undo | Functional | REPO: `lib/undo/{run,kinds}.ts` |
| Background work: Vercel crons and a Postgres job queue | Functional (crons not exercised in tests) | REPO: `deploi-app/vercel.json` (7+ crons: agents hourly, office every 15 min, alerts every 10 min…); `lib/jobs/queue.ts` |
| Event-driven autonomy (Shopify webhooks, connection events, loop guard) | Functional on synthetic data | REPO: `lib/events/*`, `lib/autonomy/on-connect.ts`; `FINISH_LEDGER.md` §3 "Autonomous detection" |
| Integration registry: 14 integrations, health, test probe, connect/reconnect/disconnect | Functional; every entry is hard-coded `liveVerified: false` | REPO: `lib/integrations/registry.ts:84-198, 248` |
| AI gateway: provider-agnostic, routine/complex routing, price table required, per-call caps, per-agent and per-case runaway guards, monthly org and agent budgets | **Built, OFF in production** | REPO: `lib/ai/config.ts:1-30`, `lib/ai/budgets.ts`. `AI_PROVIDER` is set only on two branch-scoped Preview sets (`docs/FINISH_LEDGER.md` §4) |
| Action metering ledger and overage caps | Built | REPO: `lib/metering/index.ts`; migration `20261122000066_pricing_metering.sql` |
| Stripe billing: checkout, portal, change, cancel, reactivate, cap, webhook | Built, **test mode only**, Office plans only | REPO: `app/api/billing/*/route.ts` (10 routes); `lib/billing/config.ts:6-26` (`BILLING_MODE` off/test/live; live is refused unless explicit). `docs/FOUNDER_ACTIONS.md` step 8: blocked on `STRIPE_WEBHOOK_SECRET` + `BILLING_MODE=test` |
| Shopify Billing | Built, **deliberately unused**: the app ships free | REPO: `lib/connectors/shopify/billing.ts:10`; `docs/SHOPIFY_SUBMISSION.md:102` "The app is free. It makes no Billing API calls." |
| SSRF-safe outbound fetch | Functional | REPO: `lib/net/safe-fetch.ts:81-235`. DNS is resolved and private, reserved and IP hosts are blocked; redirects are capped and re-checked; byte and time caps; per-purpose host allowlist in `lib/net/outbound.ts` |
| robots.txt parser and polite fetcher | Functional, **Shopify-feed specific** | REPO: `lib/competitors/robots.ts:13-59`; `lib/competitors/fetch.ts` (1 s interval, 5 MB, 10 s); `lib/competitors/collect.ts:38,87-130` (reads `/products.json`, at most 4 pages) |
| Competitor & Trend Watcher (public Shopify stores) | Functional | REPO: `lib/competitors/*`; `deploi-app/docs/COMPETITOR-WATCHER.md`; `e2e/competitors.spec.ts` |
| Rate limits (Postgres sliding window) | Functional | REPO: `lib/security/rate-limit.ts:1-20`; migration `…044_rate_limits.sql` |
| Content policy before outbound messages (general and fair-housing) | Functional | REPO: `lib/packs/content-policy.ts:1-15` |
| GDPR webhooks; uninstall pauses agents | Functional | REPO: `lib/connectors/shopify/compliance.ts`; `FINISH_LEDGER.md` §10 |

## A2. Existing employees (agents)

**Store, the correction-engine templates.** These are the only agents that touch a real Shopify store. REPO: `docs/FINISH_LEDGER.md` §3.

| Agent | Status |
|---|---|
| Inventory Watcher | WORKING |
| Store Health Checker | WORKING (read-only) |
| Supplier Chaser | PARTIAL (email held) |

**Store, the library agents.** The 12 agents are defined in `lib/library/agent-library.json`. On a real store, nine of them read through `liveStoreDataStub()`, which refuses with `not_wired`. REPO: `lib/library/store-data.ts:5,248-251`. They are hidden inside Shopify (`lib/shopify/embedded.ts:56-61`).

| Agent | Status | Blocker |
|---|---|---|
| Listing Writer | PARTIAL | live path fake-tested only |
| AI Visibility | PARTIAL | live path fake-tested only |
| Promo Manager | PARTIAL | needs `write_discounts` |
| Campaign | PARTIAL | drafts only |
| Order Tracker | PARTIAL | protected customer data |
| Returns | PARTIAL | protected customer data |
| Customer Care | PARTIAL | protected customer data |
| Weekly Insights | PARTIAL | protected customer data |
| Payout & Fees Checker | PARTIAL | protected customer data |

**What "AI Visibility" actually does.** It is **not** AI-search monitoring.

- It checks whether products are published to Shopify's **Agentic** sales channel, and whether each listing has a title, description, images, price and stock. It writes nothing; it recommends.
- It is gated to the **Pro plan at $499/mo** (REPO: `lib/pricing/catalog.json` store.plans[pro]).
- REPO: `lib/library/agent-library.json` (key `ai_visibility`, both action types `writes: false`); `lib/library/runners.ts:234-243`; the pack version proposes a `seo.description` write (`lib/commerce/pack/agents.ts:609-620`).
- It never queries ChatGPT, Perplexity, Gemini or Google AI Overviews. REPO: grep for those names in `lib/` finds only the regex at `lib/library/runners.ts:277`.

**Office.** Lead follow-up, scheduling, receivables, home services, property management, real estate, leasing and commission packs, plus the Missed Call and Booking agents.

- REPO: `lib/packs/*` (23 files, 3,148 lines); `lib/office/*` (36 files, 5,838 lines).
- All flagged off: `OFFICE_PHONE_AGENTS`, `OFFICE_SIGNUP`, `VITE_OFFICE_SIGNUP`.
- They run on synthetic ports. The real HubSpot, Outlook and QuickBooks clients exist but are not wired into the packs (`setPortsFactory` is never called).
- REPO: `docs/FINISH_LEDGER.md` §3 "Office", §9.

## A3. Existing commerce functionality: preserve all of it

Shopify connector:

- OAuth install with offline tokens encrypted at rest (AES-256-GCM).
- Webhooks; required scopes plus optional scopes requested at runtime.
- Reviewer store mode (`STORE_ACCESS_MODE=review` in Production).
- Four day-one corrections: overselling, publication, price, SKU.
- REPO: `lib/connectors/shopify/*`; `lib/engine/access.ts`; `deploi-app/docs/capability-matrix.md`.

Other platforms:

- WooCommerce is built (migration `…038_woocommerce.sql`, `docs/WOOCOMMERCE-SETUP.md`).
- Amazon: detection logic only; the connector refuses every call (`main:deploi-app/lib/engine/types.ts:135` `NotOperational`).

## A4. Connector infrastructure that already exists

Integration hub. REPO: `lib/integrations/registry.ts:84-198`.

| Group | Integrations |
|---|---|
| Commerce | Shopify, WooCommerce |
| Office | HubSpot, Google Calendar, QuickBooks, Salesforce, Pipedrive, Zoho CRM, Buildium |
| Email | Deploi agent mailboxes (Resend), Gmail, Microsoft 365 |
| Billing | Stripe |

- **Shared engine contract:** `Connector { listResources, readResources, applyAction }`. REPO: `main:deploi-app/lib/engine/types.ts:119-130`.
- **Platform type:** `'shopify' | 'woocommerce' | 'amazon'` (line 6). There is **no "website" platform**; the Growth slice needs one.
- **Live verification:** none of the 14 is live-verified (line 248).

**Conclusion: do not add Activepieces, Nango or n8n now.** You already own a connector registry, credential encryption, OAuth with PKCE, health probes and webhook handling. A second integration framework would be the "duplicate infrastructure" the brief itself forbids. Section D shows each one's licensing.

## A5. Production and readiness: the gap that matters most

Everything below is REPO: `docs/FINISH_LEDGER.md` §4, §5, §11 (2026-11-22) and `docs/FOUNDER_ACTIONS.md` (2026-11-24). Not re-verified today, because the Vercel API was refused.

**What each domain serves:**
- `app.getdeploi.com` serves **main @ e7d2b6c (2026-10-30)**. None of the November work is in production.
- `getdeploi.com` serves `9441dff`, which comes from a **non-main branch**.
- `dev.getdeploi.com` serves the PR #21 build.

**The production gate is NOT MET:**
- `CREDENTIALS_ENCRYPTION_KEY` is missing in Production.
- **Two exposed secrets are not confirmed rotated**: the Vercel protection-bypass secret and the Deploi (dev) client secret.
- The Resend DNS records are NXDOMAIN, and `send.getdeploi.com` points at another provider.

**Preview and dev-store problems:**
- The preview database is paused or unreachable ("tenant/user … not found").
- The dev-store run of the 12 agents is blocked.
- The dev app shows "session token rejected" because the Preview `SHOPIFY_API_SECRET` no longer matches.

**Not created or not done:**
- The production Shopify app "Deploi" has not been created; the CLI service account was refused.
- Pending production migrations: 058 to 066.
- The care-table archive is due to be dropped **on or after 2026-11-29 (today)**. REPO: `main:deploi-app/docs/PRODUCTION-LAUNCH-2026-10-30.md` "TODO". This run did not touch it.

## A6. Things the brief or your rules assume that the repo contradicts

1. **"The planned outreach store-check bot" does not exist in the repo.**
   - "Store check" in the code is the engine's fallback scan, which stands back when an agent owns a record. REPO: `main:deploi-app/lib/engine/scan.ts:176-184`.
   - There is no outreach, prospect or audit-for-any-URL code on any branch. REPO: grep for "store check" and "outreach" on both trees.
   - The free audit is new work, though it reuses `safe-fetch` and `robots`.
2. **"Shopify app = nearest path to revenue"** is true for *launch*, but **as configured the launch makes $0.**
   - The submission is "Free at launch"; Stripe refuses Shopify-billed stores. REPO: `docs/SHOPIFY_SUBMISSION.md:102,135`.
   - The paid Store plans exist only in the catalog: Starter $79, Growth $199, Pro $499, via Shopify. REPO: `lib/pricing/catalog.json`.
   - The public pricing page already shows those future plans, while the listing says Free. The submission doc itself flags this mismatch. REPO: `docs/SHOPIFY_SUBMISSION.md:136`.
3. **"The existing agent library uses AI"**: production calls no model. REPO: `lib/ai/config.ts` (`AI_PROVIDER` off by default). `main:deploi-app/docs/PRICING-PROPOSAL.md`: "No model is called in this build."
4. **Brief §19, "free-first AI"**: Gemini's free tier uses submitted data "to improve our products". The paid tier does not. DOCS-VERIFIED: https://aistudio.google.com/docs/pricing. Never send customer data to a free tier.

## A7. Current technical limitations, ranked by how much they block revenue

1. Production is a month behind, with open security items (A5).
2. No model in production (A6.3).
3. No general website crawler or SEO checks. The competitor collector reads only Shopify `/products.json` (`lib/competitors/collect.ts:87-130`).
4. No "website" platform in the connector contract.
5. Nothing records an org's industry, and nothing forces Approval Mode for regulated tenants: owners can set any action mode (`lib/autonomy/settings.ts`). This violates your rule 7 the moment a healthcare tenant can publish.
6. Every integration is unverified live.
7. Library agents are stubbed on real stores.

---

# B. Product strategy

## B1. The sequencing decision, tested against the evidence

**Your decision:** the Shopify app is the launch product, and Growth is second, starting with AI Visibility plus a free audit.

**My verdict: keep it. But split "launch" from "first revenue", because the repo makes them different paths.**

**Shopify-first is fastest to a live *software* product:**
- About 90% is built: three working agents, reviewer mode, compliance webhooks, and a listing and submission pack (`docs/SHOPIFY_LISTING.md`, `docs/SHOPIFY_SUBMISSION.md`).
- What remains is founder clicks: `docs/FOUNDER_ACTIONS.md` steps 1 to 11.
- Shopify charges 0% revenue share on the first $1M of lifetime app revenue, then 15%. DOCS-VERIFIED: https://shopify.dev/docs/apps/launch/distribution/revenue-share. Billing through Shopify is close to free for you.

**Shopify-first is not fastest to *revenue*:**
- The submission is free (A6.2).
- Turning billing on means Billing API calls (`BILLING_REQUIRED=true`) and a listing pricing change. Whether that triggers a new Shopify review is UNVERIFIED.
- Shopify review time is UNVERIFIED and outside your control.

**Growth-first is not faster to software revenue:**
- No Growth code exists: no crawler, no SEO checks, no audit page, no Growth plan in the catalog.
- The commoditized parts (AI visibility tracking, auto SEO fixes) already sell for $10 to $99/mo (Section F).

**Fastest to first dollar: a human-assisted audit sold through a Stripe Payment Link.**
- No code at all: a Stripe dashboard link plus a form.
- It runs in parallel with the Shopify review and doubles as customer discovery for the audit's design.
- Details in H1.

**Recommendation:**
1. Ship the Shopify app free, as planned.
2. In the same week, sell the human-assisted audit.
3. Build audit v0 as software only after 5 paid audits show which findings buyers value.

## B2. Recommended offering, positioning and customers

**Offering, in order:**
1. **Deploi for Shopify.** Free at launch, with paid Store plans switched on once reviewed.
2. **Deploi Growth Audit**, human-assisted, $149.
3. **Deploi Growth (software)**, when audit v0 exists.

**Positioning.** "AI employees that do the work and show proof it worked."

Proof is the one thing the repo has that competitor pages don't advertise: a fresh read after every write, and a versioned authorization per action (Section F). Lead with it, not with "AEO/GEO".

**First customers:**
- **Shopify merchants** (the Store product).
- **Local service businesses that are not healthcare:** home services, real estate, property management.
  - Office already has packs for these (`lib/packs/home-services.ts`, `real-estate.ts`, `property-management.ts`).
  - Fair-housing content checks already exist.
  - One extra customer covers $149.
- **ABA, dental and other healthcare go after the regulated-tenant lock exists (C7).** The brief's ABA examples (Medicaid, a child's enrollment) are exactly where lead follow-up turns into PHI.

## B3. Smallest commercially viable SaaS

Exists on PR #21 today:
- Sign-up and creating an org: `/start`.
- Stripe checkout: Office plans, test mode.
- Agents, approvals, proof, the command center.

Missing for a self-serve paid Growth SaaS:
1. A Growth plan in `lib/pricing/catalog.json` mapped to a Stripe price.
2. The audit, with stored results.
3. At least one Growth agent that produces work on a non-Shopify site.
4. The regulated lock.
5. `AI_PROVIDER` on in production with a budget.
6. Live Stripe.

## B4. Onboarding, free audit, subscription and managed services

**Onboarding:** URL, then audit, then confirm business facts, then `/start` (existing), then plan (Stripe), then activate (existing switches), then optional integrations.

**Free audit:**
- Public, rate-limited, and cached per origin for 24 h.
- At most 25 pages. Shows evidence for every finding.
- Shareable link.
- The CTA is "Activate".

**Subscriptions:** one catalog file (`lib/pricing/catalog.json`) with three billing routes:
- Shopify for Shopify merchants (required: Stripe refuses Shopify-billed stores, `docs/SHOPIFY_SUBMISSION.md:135`).
- Stripe for everyone else.

**Managed services:**
- **Only the $149 audit for now.** Your time is the bottleneck (Section E).
- No $999 to $2,999 managed tier until there is staff to deliver it. A solo founder with a day job cannot honour a managed SLA.

---

# C. Technical architecture

## C1. Principle

Growth is a **third workspace and a pack**, not a new platform. It reuses:

- **Tenancy and identity:** orgs/RLS, auth/sign-up.
- **Agent core:** agents/policies/grants, the discovery detectors, approvals and cases.
- **Execution:** the engine's verify-after-write, metering, the AI gateway and budgets.
- **Integrations and safety:** the integration registry, safe-fetch/robots, rate limits, audit, undo.

## C2. Reusable as-is

| Need from the brief | Reuse |
|---|---|
| Tenants, roles, team | `lib/platform/*`, RLS |
| Employee registry and activation | `lib/library/agent-library.json`, `lib/library/switches.ts`, `lib/packs/registry.ts` |
| Observe, detect, opportunity | `lib/discovery/registry.ts` and `detectors/*`: add `growth-*` detectors |
| Approvals, autonomy modes | `lib/approvals`, `lib/autonomy/*` |
| Execute, verify, evidence | `lib/engine/execute.ts`, `outcomes.ts` |
| Work history, audit, reports | `lib/agents/worklog.ts`, `lib/engine/audit.ts`, `lib/agents/weekly.ts` |
| Background processing | `lib/jobs/queue.ts`, Vercel crons |
| Model routing, cost caps | `lib/ai/*` (routine/complex models, price table, budgets) |
| Usage and billing | `lib/metering`, `lib/billing/*`, `lib/pricing/catalog.json` |
| Safe crawling | `lib/net/safe-fetch.ts`, `lib/competitors/robots.ts` |
| Public-endpoint abuse control | `lib/security/rate-limit.ts` |

## C3. Missing components

| Component | Size | Notes |
|---|---|---|
| `website` platform plus a read-only site connector | Minor | Extend `Platform` in `lib/engine/types.ts` |
| Generic HTML crawler | Minor | Sitemap, ≤25 pages, HTML only, hash-dedupe, conditional GET. Reuses safe-fetch, robots and politeness. Cheerio-style parsing |
| Technical SEO checks | Minor | Pure `CheckDef`s (title, meta, h1, canonical, robots meta, JSON-LD types, broken internal links, sitemap presence, mobile viewport) |
| PageSpeed / CrUX lookup | Minor | Server-side key |
| Public audit endpoint and report page | Minor | `POST /api/public/audit` plus a shareable token |
| Business-fact store (verified vs inferred) | Minor | Today: `agencies.onboarding` jsonb (`lib/platform/signup.ts:27`) |
| AI-answer sampling with a methodology record | Substantial | Paid infrastructure (E) |
| Content pipeline (brief, draft, fact check, approval, publish) | Substantial | Needs the AI gateway on |
| WordPress write connector with fresh-read verify | Substantial | Application Passwords over HTTPS. DOCS-VERIFIED: https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/ |
| Search Console connector | Substantial + external | OAuth, quotas (D) |
| Regulated-tenant lock | Minor | C7 |
| Growth plan in the catalog and a Stripe price | Minor | |

## C4. Database changes (conceptual; adapt to existing names)

- **`growth_sites`**: `org_id`, `origin`, `verified_owner` (bool), `industry_class`.
- **`crawl_pages`**: `site_id`, `url`, `fetched_at`, `status`, `content_hash`, `title`, `meta_description`, `h1`, `canonical`, `schema_types[]`, `outlinks` (count), `issues` (jsonb).
- **`audit_reports`**:
  - Fields: `origin`, `public_token`, `requester_ip_hash`, `created_at`, `findings` (jsonb with evidence), `cost_usd`.
  - Unique on `(origin, date)` so a repeat request is served from cache.
- **`visibility_observations`**:
  - Fields: `org_id`, `platform`, `query`, `observed_at`, `locale`, `model_version`, `sources[]`, `mentioned`, `competitors[]`, `raw_ref`.
  - `method` is one of `model_api | grounded_api | manual_sample`. This keeps your brief's §11 measurement-integrity rule.
- **`business_facts`**: `org_id`, `key`, `value`, `source` (url / owner / inferred), `verified_by`, `verified_at`.
- **`agencies.industry_class`**: one of `general | healthcare | legal | financial | housing`.

Every table gets RLS, plus an archive-safe rollback in `supabase/rollback/`, matching the repo's convention.

## C5. Employee orchestration and business intelligence

- **Do not build nine Growth employees.** The repo has two agent systems already: engine agents and library/pack agents, plus the "crew" roster (`crew_members`, migration `…062`).
- **Start with one Growth pack containing two agents:**
  - **Site Health**: crawl plus checks plus PSI.
  - **AI Visibility (Growth)**: sampling plus recommendations.
  - Both write findings into `lib/discovery` as cases. The command center already renders those.
- **Business intelligence is shared per org** through `business_facts`. Agents may cite only `verified` facts in anything published. Inferred facts are shown only as "Deploi thinks… confirm?".

## C6. Connector architecture and permission enforcement

- **Read path:** connector reads go through the registry. Writes go only through `applyAction`, with `allowedFields` from the granted policy version. The engine already enforces this (`lib/engine/execute.ts`; `tests/merchant/connector-plugin.test.ts`).
- **No new framework.** Keep the existing registry (A4).
- **Optional future:** lift individual MIT-licensed Activepieces piece code as a *reference* for request shapes. Licence: D1.

## C7. Security controls and the regulated-industry rule (your rule 7)

**Already in place** (REPO, A1):
- SSRF guard and the outbound allowlist.
- RLS; encrypted credentials.
- Prompt-injection stance: files and content are data, never permissions (`deploi-app/docs/HOW-AGENTS-WORK.md` "Where the rules come from").
- Rate limits; production auth guard.

**Must add for Growth:**
1. **`industry_class` at sign-up and in the audit.**
   - It is self-declared and staff-correctable.
   - A tenant left unclassified that names healthcare, legal or financial terms defaults to `healthcare`, `legal` or `financial` until a person confirms otherwise.
2. **Forced Approval Mode for publishing in regulated classes**, enforced in code in two places:
   - **(a)** `lib/autonomy/settings.ts` refuses any mode above "approve" for publish, outbound-message and review-reply action types.
   - **(b)** The engine execute gate re-checks at write time. A row edited in the database still cannot publish without approval.
   - Tests mirror `tests/merchant/scopes.test.ts`.
3. **No PHI ingestion:**
   - Growth connectors read only public pages and aggregate analytics.
   - No inbound-lead body, CRM contact or mailbox read for healthcare tenants. Office lead follow-up stays disabled for `healthcare`.
   - The content policy (`lib/packs/content-policy.ts`) gains a `health_privacy` kind: no patient identifiers in replies, and no confirming someone is a patient in a review response.
4. **The audit crawler blocks paths that look like patient portals** (`/portal`, `/patient`, `/login`) and never submits forms.

**Where the brief conflicts with rule 7:**

| Brief § | Conflict | Fix |
|---|---|---|
| §6, §47 | Targets ABA, dental, home health and behavioral health first | Sequence these after the lock exists |
| §8, §38 | Autonomous Mode is generally available | Unavailable for publishing when regulated |
| §12 | ABA example queries ("Medicaid", "enroll my child") | Fine as public content topics. Never as lead data |
| §14 | "Regulated content must receive *appropriate* review" | Must be mandatory approval, not appropriate review |
| §16 | Drafting review responses | Review replies in healthcare can disclose patient status. Approval required, plus the `health_privacy` check |
| §17 | Scheduling and autonomous social publishing | Approval only for regulated tenants |
| §18, Sales Follow-Up Employee | "Monitor incoming leads, send follow-ups, qualify inquiries, update CRM" | A healthcare inquiry often contains health information. **Excluded for healthcare tenants** |
| §27, §28 | CRM and Gmail reading | Excluded for healthcare tenants |
| §31 | CMS/NPI data for "provider discovery" and outreach | Public data, but outreach must still follow the brief's own consent rule. Not for patient targeting |
| §42 | "*Primarily* use public business information" | Must be **only**, for healthcare |
| §48 | ClaimYours is healthcare billing | Deploi audits only its public website and aggregate analytics. Never ClaimYours claim data |

**Old data to resolve.** Pre-agent care-product tables were archived, not deleted, with drop due today. REPO: `main:deploi-app/docs/PRODUCTION-LAUNCH-2026-10-30.md`. The launch record says the rows were synthetic (`.example` addresses). Confirm, then drop. That is your decision.

## C8. Background processing and verification

- **Audit:** runs on the job queue, not in the request. The page polls.
- **Monitoring:** weekly crawl per site, then the incremental crawl reuses `content_hash`.
- **Verification:**
  - **Site writes:** re-fetch the public URL and diff the field.
  - **IndexNow:** only "202/200 accepted", never "indexed". DOCS-VERIFIED: https://www.indexnow.org/documentation.

## C9. UI claims you must confirm yourself (I cannot take screenshots)

| Claim | Route / component | API |
|---|---|---|
| Command center with Needs you and Done with proof | `/store` (newest branch, on dev.getdeploi.com) | `GET /api/app/command-center` (`app/api/app/command-center/route.ts:14`) |
| Self-serve org creation | `/start` (`app/start/page.tsx`) | server action `app/start/actions.ts` |
| Office Stripe checkout (test) | `/office` billing | `POST /api/billing/checkout`; proof `proof/` commit `f6f49b5` |
| Pricing shows future paid plans | getdeploi.com `/pricing` (`src/pages/Pricing.tsx`) | static, from `lib/pricing/catalog.json` |
| Production still on the October build | app.getdeploi.com | none: open it and compare with dev.getdeploi.com |

---

# D. Connector feasibility (scope per your rule 4)

All facts are DOCS-VERIFIED (fetched this session) unless labelled otherwise.

## D1. Licensing of the open-source candidates

| Project | License | Can Deploi embed it in closed SaaS? | Source |
|---|---|---|---|
| Activepieces | MIT except `packages/ee/**` (Enterprise license: production use needs a paid subscription). Pieces live outside `ee`, so MIT | Yes, for non-`ee` code and pieces | https://raw.githubusercontent.com/activepieces/activepieces/main/LICENSE, …/packages/ee/LICENSE |
| Nango | Elastic License 2.0. You may not provide it "to third parties as a hosted or managed service" exposing a substantial set of its features. Cloud: Free (10 connections), PAYG $50/mo base plus $0.29/connection | Use their cloud, or self-host for internal plumbing only. Self-hosting is Enterprise-only | https://raw.githubusercontent.com/NangoHQ/nango/master/LICENSE, https://nango.dev/pricing |
| n8n | Sustainable Use License: internal business use only. Embedding its UI needs an OEM agreement. A hidden backend is allowed on paid plans per the OEM page | Not as an embedded product without a deal | https://raw.githubusercontent.com/n8n-io/n8n/master/LICENSE.md, https://docs.n8n.io/deploy/host-n8n/deploy-as-an-oem-integration.md |
| Firecrawl | Server AGPL-3.0; SDKs MIT. Cloud free tier 1,000 credits/mo | SDK + their cloud: yes. Self-hosting a modified server brings AGPL network obligations | https://raw.githubusercontent.com/mendableai/firecrawl/main/LICENSE, https://www.firecrawl.dev/pricing |
| Crawl4AI | Apache 2.0 **plus an attribution requirement** (a credit line in an About/Credits section) | Yes, with the credit line. Python, so it needs separate hosting | https://raw.githubusercontent.com/unclecode/crawl4ai/main/LICENSE |
| Crawlee | Apache 2.0 | Yes | https://raw.githubusercontent.com/apify/crawlee/master/LICENSE.md |
| Lighthouse | Apache 2.0 | Yes; via the PSI API there is nothing to host | https://raw.githubusercontent.com/GoogleChrome/lighthouse/main/LICENSE |

**Recommendation:**
- **None of these as infrastructure.** Extend `safe-fetch` and the existing registry, and parse HTML with a small parser.
- Use the PSI API instead of hosting Lighthouse.
- Firecrawl and Crawl4AI only if JavaScript-rendered sites turn out to matter in paid audits. Then prefer Firecrawl's cloud via its MIT SDK over a self-hosted Python service.

## D2. Full assessment: Phase 1 to 3 connectors, plus Shopify and Stripe

Columns are your 16 fields, condensed:

- **Docs**: official documentation
- **OSS**: open-source implementation
- **Lic**: commercial licensing restriction
- **Auth**: authentication
- **Cust req**: what the customer must have
- **Free**: free allowance
- **Paid**: paid cost
- **Approval**: developer approval needed
- **Read / Write**: available actions
- **Cx**: implementation complexity
- **Sec**: security risk
- **Emp**: relevant Deploi employees
- **Prio**: commercial priority
- **Verify**: how a result is verified
- **Maint**: maintenance burden

| Connector | Docs | OSS | Lic | Auth | Cust req | Free | Paid | Approval | Read | Write | Cx | Sec | Emp | Prio | Verify | Maint | Class |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| HTTP crawler (Crawlee/Cheerio pattern; build on safe-fetch) | crawlee.dev (UNVERIFIED page); license DOCS-VERIFIED | Crawlee Apache-2.0 | none | none | a public site | n/a | own compute only (UNVERIFIED Vercel cost) | none | HTML, sitemap, robots | none | Low (safe-fetch exists) | SSRF and prompt injection: handled by `safe-fetch` and the data-not-instructions rule | Site Health, Competitor | **P0** | n/a | Low | Free, immediately available |
| Playwright rendering | playwright.dev (UNVERIFIED) | Apache-2.0 (UNVERIFIED) | none | none | none | n/a | heavy serverless compute (UNVERIFIED) | none | rendered DOM | none | Medium | larger SSRF surface | Site Health | P2: only if audits need JS sites | n/a | Medium | Open source with hosting costs |
| Lighthouse / PageSpeed Insights v5 | developers.google.com/speed/docs/insights/v5/get-started (DOCS-VERIFIED) | Lighthouse Apache-2.0 | none | API key ("after you have an API key"; key optional per page) | public URL | not stated on the page; 25k/day is UNVERIFIED | none known | none | perf, SEO and accessibility audits | none | Low | key server-side only | Site Health | **P0** | re-run after a fix | Low | Free tier with usage limits |
| CrUX API | developer.chrome.com/docs/crux/api (DOCS-VERIFIED) | none | none | API key | site has enough traffic | 150 queries/min/project, free | cannot buy more | none | real-user Core Web Vitals | none | Low | low | Site Health | P1 | trend over 28 days | Low | Free and immediately available |
| Wikidata / WDQS | mediawiki.org WDQS manual; WMF User-Agent policy (DOCS-VERIFIED) | n/a | CC0 data (UNVERIFIED) | none; **informative User-Agent with contact required** | none | 60 s processing per 60 s per client, 5 parallel queries per IP | none | none | entity facts | none (we do not edit) | Low | contact in UA: use a generic product contact, not the founder's | AI Visibility | P2 | n/a | Low | Free with usage limits |
| GDELT DOC 2.0 | blog.gdeltproject.org DOC 2.0 (DOCS-VERIFIED) | n/a | not stated | none | none | live API asks for ≤1 request per 5 s | none published | none | news mentions, 3-month window | none | Low | untrusted text | Reputation | P3 | n/a | Low | Free with usage limits |
| Common Crawl | commoncrawl.org/terms-of-use (DOCS-VERIFIED) | n/a | Limited licence; content keeps its owners' terms; you indemnify them (incl. AI claims); counsel recommended | none | none | free | bandwidth/compute (UNVERIFIED) | none | historical pages | none | High (large data) | copyright | Competitor | **Defer** | n/a | High | Open source with hosting costs |
| Gemini API (model) | aistudio.google.com/docs/pricing (DOCS-VERIFIED) | n/a | **free tier trains on your data; paid tier does not** | API key | none | free tier exists; do not use for customer data | e.g. 2.5 Flash-Lite $0.10/$0.40 per 1M tokens; 2.5 Flash $0.30/$2.50 | none | n/a | n/a | Low (`lib/ai` gateway is provider-agnostic) | data use; key server-side | all | **P0** (paid tier) | output validation | Low | Paid API |
| Google Search Console | developers.google.com/webmaster-tools/limits (DOCS-VERIFIED) | none | none | OAuth (`webmasters.readonly`). Whether it is a "sensitive" scope needing Google verification is UNVERIFIED | verified GSC property | Search Analytics 1,200 QPM per site; URL Inspection 2,000/day per site | none | Google OAuth app verification likely (UNVERIFIED) | queries, clicks, impressions, position, URL inspection | sitemaps submit (UNVERIFIED) | Medium | refresh-token storage: use existing encryption | Site Health, Content | **P1** | n/a | Medium | Free with customer authorization (+ likely approval) |
| Google Analytics 4 Data API | developers.google.com/analytics/devguides/reporting/data/v1/quotas (DOCS-VERIFIED) | none | none | OAuth (`analytics.readonly`, UNVERIFIED) | GA4 property | 200k tokens/property/day, 40k/hour, 10 concurrent | none | likely Google verification (UNVERIFIED) | sessions, sources, conversions, AI-referrer traffic | none | Medium | aggregate only; never PII | Growth Manager | P1 | n/a | Medium | Free with customer authorization |
| Bing Webmaster API | learn.microsoft.com/en-us/bingwebmaster/getting-access (DOCS-VERIFIED) | none | "Do not give out your API key to any 3rd party" | **OAuth recommended**; one API key per user, so for SaaS use OAuth | verified Bing site | not stated | none | Microsoft app registration (UNVERIFIED review) | search performance, crawl issues | URL submission | Medium | the API-key path is disallowed for a third party | Site Health | P2 | n/a | Medium | Free with customer authorization |
| Google Business Profile | developers.google.com/my-business/content/prereqs (DOCS-VERIFIED) | none | none | OAuth | **profile verified and active for 60+ days, plus a website**, applied for through a form | **0 QPM until approved**, then 300 QPM | none | **Application for Basic API Access** | profile, reviews | posts, replies, info updates | Medium | review replies: regulated risk (C7) | Reputation, Local | P1 (apply early) | read back the profile | Medium | Free with developer approval |
| WordPress REST | developer.wordpress.org/rest-api/using-the-rest-api/authentication/ (DOCS-VERIFIED) | WP is GPL; we only call the API | none | Application Passwords (WP ≥ 5.6), Basic Auth over HTTPS | WP admin user; HTTPS site | free | none | none | posts, pages, media, SEO plugin fields (plugin-dependent, UNVERIFIED) | create/update posts and pages | Medium | stored app password: use existing encryption; scope to an Editor user | Content, Site Health | **P1** | GET the post plus re-fetch the public URL | Medium (plugin variance) | Free with customer authorization |
| Shopify (existing) | shopify.dev revenue-share (DOCS-VERIFIED); Admin API per repo docs | n/a | Shopify Partner terms | OAuth app install, offline tokens | a Shopify store | 0% rev share on first $1M lifetime, then 15%; $19 registration | 2.9% processing on billing | **App Store review; protected customer data review for 6 agents** | products, inventory, publications, SEO fields | inventory policy, publish, price, SKU, `seo.description` | Built | encrypted tokens; HMAC webhooks | all Store agents, AI Visibility | **P0** | fresh read (built) | Medium (API versions quarterly, UNVERIFIED) | Free with developer approval |
| WooCommerce (existing) | repo `docs/WOOCOMMERCE-SETUP.md` | n/a | none | REST keys | WooCommerce store | free | none | none | products, stock | backorders | Built (unverified live) | https-only, no private hosts (`lib/net/outbound.ts`) | Store | P2 | fresh read | Medium | Free with customer authorization |
| IndexNow | indexnow.org/documentation (DOCS-VERIFIED) | n/a | none | key file at the site root (8 to 128 characters) | can host a file (WP plugin, or site write access) | free; ≤10,000 URLs/POST; 429 on too many | none | none | none | URL change notification | Low | none | Site Health, Content | P2 | 200/202 only means "received", **never "indexed"** | Low | Free and immediately available |
| Stripe | stripe.com/pricing, stripe.com/billing/pricing (DOCS-VERIFIED) | n/a | Stripe terms | secret key + webhook secret | none (we are the merchant) | n/a | **2.9% + 30¢** US card; **Billing 0.7%** of billed volume | none | subscriptions, invoices | checkout, portal, cancel | Built (`lib/billing/*`) | webhook signature (built); live mode gated (`lib/billing/config.ts:14`) | Billing | **P0** | webhook state + status API | Low | Paid API |

## D3. Everything else: one line each

| Connector | Classification | Blocker |
|---|---|---|
| Google Trends | Restricted or unavailable | Official API availability not verified this session (UNVERIFIED) |
| Google Ads API (Keyword Planner) | Free with developer approval | Needs a developer token, and planner volumes need an active ads account (UNVERIFIED) |
| Internet Archive | Free with usage limits | Low commercial value for the first slice |
| Schema.org | Free, immediately available | A vocabulary, not a connector: use it inside the checks |
| W3C Validator | Free with usage limits | Public endpoint use at SaaS volume is UNVERIFIED |
| Groq | Free tier with usage limits | Free-tier data and commercial terms not verified (UNVERIFIED) |
| OpenRouter | Paid API | Per-model data policies vary (UNVERIFIED) |
| Hugging Face | Open source with hosting costs | Per-model licences; you pay for hosted inference |
| Ollama | Open source with hosting costs | Needs GPU hosting; no fit on Vercel |
| Brave Search API | Paid API | $5 per 1k searches, about $5/mo credit; storing results needs a custom plan. DOCS-VERIFIED https://brave.com/search/api/ |
| OpenAI / Anthropic / Perplexity / Grok APIs | Paid API | Model APIs are not consumer AI-search results (brief §11) |
| Webflow | Free with customer authorization | Needs a write connector plus verification |
| Wix | Requires customer subscription | App market review (UNVERIFIED) |
| Squarespace | Restricted or unavailable | No general page-publishing API (UNVERIFIED) |
| Ghost | Free with customer authorization | Small market for the first wedge |
| Drupal / Strapi / Contentful / Sanity | Free with customer authorization | Low demand among local SMBs |
| GitHub | Free with customer authorization | Only for code-based sites; PR-based publishing |
| Facebook / Instagram / Threads | Free with developer approval | Meta app review and business verification (UNVERIFIED) |
| LinkedIn | Free with developer approval | Marketing API partner approval (UNVERIFIED) |
| YouTube Data / Analytics | Free with customer authorization | Google OAuth verification; upload quota cost (UNVERIFIED) |
| TikTok | Free with developer approval | Content Posting API audit (UNVERIFIED) |
| Pinterest | Free with developer approval | Trial-access review (UNVERIFIED) |
| Bluesky / Mastodon | Free, immediately available | Low SMB demand |
| X / Reddit | Paid API | Commercial access is paid (UNVERIFIED) |
| Apple Business Connect / Bing Places | Restricted or unavailable | Portal access ≠ third-party API (brief's own caveat) |
| OpenStreetMap / Overpass / GeoNames | Free with usage limits | Usage policies forbid heavy use (UNVERIFIED) |
| Foursquare / Google Maps Platform | Paid API | Per-request pricing and display terms (UNVERIFIED) |
| HubSpot | Free with customer authorization | Built (`lib/office/hubspot.ts`), not live-verified |
| Google Sheets | Free with customer authorization | Google OAuth verification (UNVERIFIED) |
| Zoho / Salesforce / Pipedrive | Free with customer authorization | Built (Office), not live-verified |
| Freshsales / GoHighLevel | Requires customer subscription | Not built |
| Twenty / SuiteCRM / EspoCRM | Open source with hosting costs | The customer hosts it; tiny SMB share |
| Hunter | Paid API | Outreach-consent and compliance burden |
| Gmail / Microsoft Graph | Free with developer approval | Built; Google sensitive/restricted verification and Microsoft publisher verification. REPO: `main:deploi-app/docs/READINESS-REPORT.md` §2 |
| Resend | Paid API | Built; blocked on DNS (A5) |
| Brevo / Mailchimp / Listmonk / Mautic | Free tier with usage limits | Duplicates Resend |
| Telegram / Discord / Slack | Free with customer authorization | Notifications only; low priority |
| Twilio (SMS/voice) | Paid API | Built; needs an account and A2P 10DLC registration, 1 to 3 weeks. REPO: `docs/FOUNDER_ACTIONS.md` B1 |
| Google Calendar / Cal.com / Calendly / MS Calendar | Free with customer authorization | Google Calendar built (Office); others not |
| Drive / Docs / Notion / Trello / ClickUp / Airtable / Asana | Free with customer authorization | Not Growth-critical |
| ERPNext / Odoo | Open source with hosting costs | Out of scope |
| Amazon SP-API | Free with developer approval | Detection only in the repo; seller app registration |
| Etsy / eBay / BigCommerce / Square | Free with developer approval | Not built |
| Medusa / Saleor | Open source with hosting costs | Tiny market |
| CMS Data / NPI / PubMed | Free, immediately available | Public data only; no patient targeting (C7) |
| Census / BLS / FRED | Free with usage limits | Keys required (UNVERIFIED); market sizing only |
| SEC EDGAR / SAM.gov / USAspending / Data.gov | Free with usage limits | Not relevant to the first wedge |
| OpenAlex / Crossref | Free with usage limits | Content research only |
| Activepieces / Nango / n8n / ACI.dev / Automatisch / MCP servers | see D1 (ACI.dev, Automatisch and MCP servers: UNVERIFIED) | Duplicates the existing registry (A4) |

## D4. Connectors you can genuinely implement now

These need no approval and no customer subscription:

- The safe-fetch crawler
- PSI
- CrUX
- IndexNow
- Wikidata (with a proper User-Agent)
- A paid-tier Gemini or other model through `lib/ai`

WordPress (Application Passwords) is next. Start the **Google Business Profile access application** now, because its approval is the long pole.

---

# E. Financial assessment

Assumptions are labelled. Model prices are DOCS-VERIFIED for Gemini. The Sonnet and Haiku prices come from the repo's own proposal (REPO: `main:deploi-app/docs/PRICING-PROPOSAL.md`) and were not re-verified.

| Unit | Inputs | Estimate |
|---|---|---|
| Free audit (25 pages, PSI, summary, 10 sampled prompts) | Crawl ≈ negligible compute (UNVERIFIED). PSI free. Summary 60k in / 3k out on 2.5 Flash-Lite ($0.10/$0.40) ≈ $0.007, or 2.5 Flash ≈ $0.026. Grounded sampling via Brave search 10 × $0.005 = $0.05, plus a model call ≈ $0.01 | **≈ $0.05 to $0.10** |
| Monitored website / month | Weekly incremental crawl ≈ $0.10; 25 prompts × 4 weeks = 100 samples ≈ $0.60 | **≈ $1 to $3** |
| Monitored search query / month | weekly sample ≈ $0.006 | **≈ $0.03** |
| Content piece (brief + draft + fact check) | 20k in / 4k out on a stronger model: Sonnet per the repo's figures $2/$10 → ≈ $0.08 | **≈ $0.05 to $0.15** |
| Payment processing on $99/mo (Stripe) | 2.9% + $0.30 + 0.7% Billing | **≈ $3.86** |
| Payment processing on $99/mo (Shopify) | 0% share under $1M; 2.9% processing (DOCS-VERIFIED) | **≈ $2.87** |
| Hosting (Vercel, Supabase) | Plan costs UNVERIFIED; fixed, not per customer at this scale | n/a |

**Gross margin.** Direct costs per customer at Starter or Growth usage are about $5 to $10/mo. That gives roughly **90%+ on direct cost** at $99 to $249 (estimate; it excludes support).

**The real cost is your hours.**
- Human-assisted delivery takes about 1 evening per audit, which caps you at 2 to 3 audits a week.
- So the audit is a validation tool, not a business.
- No managed tier until there is someone else to deliver it.

**Recommended allowances (Growth, when built):**

| Plan | Sites | Pages/week | Sampled prompts/month | Content drafts/month |
|---|---|---|---|---|
| Starter | 1 | 100 | 100 | 4 |
| Growth | 1 | 300 | 300 | 12 |

Above that: overage through the existing metering (`lib/metering`).

**Hard per-org AI budget** through `ai_budget_overrides` (built). The default is $15/mo per org (`lib/ai/config.ts`, `AI_ORG_MONTHLY_USD`).

**Cost optimisation:**
- Hash-based incremental crawling.
- A 24 h audit cache per origin.
- Routine model for extraction, complex model only for drafts. The routing is built.
- No browser rendering by default.

---

# F. Competitive assessment (your rule 6)

Sources were fetched this session by a research sub-agent (DOCS-VERIFIED via summarizer). "Not mentioned" means only "not on the pages fetched".

| Competitor | Price points | Autonomous site changes? | AI visibility tracking | Source |
|---|---|---|---|---|
| **Search Atlas** | Starter **$99** (1 site, 1 AI provider, 3 GBP); Growth $199; Pro $399; Agency from $999 | **Yes.** OTTO deploys titles/meta, schema, internal links, content and more via pixel, Cloudflare Worker or CMS (WordPress, HubSpot, Webflow, **Shopify**, Contentful, Duda). Approval mode, per-item edit, rollback. Atlas Agent writes and publishes content | Yes, up to 7 engines on Pro | https://searchatlas.com/pricing, /otto-seo/, /atlas-agent/ |
| **Semrush** | SEO $139; AI Visibility toolkit **$99** | GBP agent posts and replies; no site writes seen | Yes | https://www.semrush.com/prices/, kb/1493, kb/1391 |
| **Profound** | Enterprise only (Starter and Growth retired 2026-09) | No publishing mentioned | 10 engines | https://www.tryprofound.com/pricing |
| Ahrefs | $29 to $449; Brand Radar from $199 | No | 6 engines | https://ahrefs.com/pricing |
| Peec AI / Otterly / Surfer / HubSpot AEO | $95 / €29 / $95 / $50 entry | No | Yes | peec.ai, otterly.ai, surfer.ai, hubspot.com pricing pages |
| Shopify apps: StoreRank / Swap Discovery / Visibly / AIVisible | $29 to $289 / $249 to $599 / free to $199 / $10 to $64 | **Yes.** Auto-rewrites titles, descriptions, meta, schema; approve-or-auto toggle | Yes | apps.shopify.com listings fetched |

**What Deploi does that these three do not (Search Atlas, Semrush, Profound), from fetched pages only:**

1. **Shopify inventory and catalog-data corrections**: overselling policy, price against a price list, SKU mapping, publication against the merchant's rules, with fresh-read verification.
   - None of the three, and none of the Shopify GEO apps, mention inventory or stock corrections.
   - REPO: `deploi-app/docs/capability-matrix.md`.
2. **Proof after every write, plus an authorization version bound to each action.**
   - REPO: `lib/engine/execute.ts`, `lib/agents/policy.ts`.
   - Search Atlas has approvals and rollback, but its pages don't mention post-write verification or versioned grants. This is a real but **soft** gap: a buyer won't search for it, and it must be shown in the product, not claimed.
3. **Code-enforced Approval Mode for regulated tenants**, once C7 is built. Not mentioned by any of them. It is a gap only after you build it.
4. **One workforce across store operations, office work and growth.** None of the three run inventory, supplier email or missed-call follow-up.

**Where there is no gap: state this plainly in your own planning.**

- **At $99/mo, for SEO and AI visibility, there is no gap.** Search Atlas Starter already does autonomous on-site fixes, CMS publishing (including Shopify), GBP and AI visibility for $99. Semrush sells AI visibility tracking alone for $99. A Deploi Growth "Starter $99" as the brief describes it would be a weaker copy.
- **At about $249/mo, for multi-engine tracking and auto-fixes, there is no gap.** Peec Pro $245, Ahrefs Standard $249, Search Atlas Growth $199, Swap Discovery $249.
- **The repo's AI Visibility agent at $499 (Store Pro) is overpriced against the market**: Shopify apps do more for $10 to $289. Keep it as a bundled extra, not a reason to upgrade.

**Recommended wedge:**
- Not "AEO/GEO". It is **"operations plus growth for a Shopify store, with proof"**: the Store agents plus a free audit of the storefront that reports both catalog problems and visibility gaps in one place.
- For service businesses: the **missed-call-to-booking** chain (built, flagged off), plus a site audit.

---

# G. Commercial assessment

**Pricing.**
- Keep the repo's Store catalog for Shopify: $79/$199/$499, 14-day trial (`lib/pricing/catalog.json`). Revisit after 10 paying stores.
- Do **not** publish the brief's Growth tiers yet.
- When Growth ships, sell it as a **Store add-on (about $49/mo)** and as an Office add-on. Don't sell it as a standalone $99 SEO tool against Search Atlas.
- These are hypotheses, not validated prices.

**Managed services:** only the $149 audit (B4).

**Free-to-paid:**
- Free audit → shareable report → "Activate" (Store: install the app; others: Stripe checkout).
- In the 48 h version, the "free" step is a 3-finding teaser, written by you, sent from a request form.

**Acquisition, in this order:**
1. Shopify App Store listing.
2. ClaimYours as the internal case study (public-site audit only; label it internal).
3. 20 hand-picked local service businesses a week, each emailed with one real finding from their site.
4. Shopify merchant communities.
5. LinkedIn.

**Outreach template** (honest, no guarantees):

> Subject: one thing on {{site}} that's costing you visibility
>
> I looked at {{site}} and found {{specific finding with evidence, e.g. "your service pages have no title tags, so Google shows 'Home' for all 6"}}. I run Deploi, software whose AI agents find and fix issues like this and show proof each fix went live. For $149 I'll send a full audit within 2 business days with the replacement text written for you. No ranking or lead guarantees. Reply "audit" and I'll send the link.

**Launch-readiness checklist:**
- [ ] Production gate (a), (b), (d) closed (A5)
- [ ] PR #21 merged and shipped
- [ ] Shopify app submitted
- [ ] Stripe Payment Link live for the $149 audit
- [ ] Intake form live
- [ ] Refund policy written
- [ ] Sample audit (ClaimYours) done
- [ ] Pricing page says "Free during launch" for Store, or matches the listing (`docs/SHOPIFY_SUBMISSION.md:136`)
- [ ] Terms reviewed by counsel (`docs/FOUNDER_ACTIONS.md` step 10)

---

# H. Implementation roadmap

## How the estimates work

- **The unit is a founder evening (FE):** about 2 to 3 hours, directing Claude Code sessions plus your own clicks.
- **Capacity:** about 4 FE a week, alongside your job and ClaimYours.
- **Calendar waits are separate:** Shopify review, Google approval, DNS, A2P. They are UNVERIFIED in duration and outside your control.

## H1. 48-hour plan: the smallest honest paid offering

**Offer: "Deploi Growth Audit", $149 one-time, human-assisted, delivered within 2 business days.** Paid via a Stripe Payment Link, which needs no code.

**What the buyer gets on day 1:**
- A Stripe receipt.
- A confirmation email with the delivery date.
- An intake form: URL, services, location, 3 competitors, and the 5 questions customers ask them.

Delivery (≤2 business days) is a written report containing:

1. PageSpeed / Lighthouse mobile and desktop scores, with the top 5 issues. Free PSI, run by you.
2. Title, meta, H1 and schema check on the homepage and up to 10 key pages, **with replacement text written out**.
3. 10 customer questions sampled by hand in ChatGPT, Perplexity and Google, recording:
   - whether they appear;
   - who appears instead;
   - which sources were cited;
   - the date and time, labelled "manual sample, not a ranking".
4. The 5 highest-value fixes, in order.
5. What Deploi's agents would do continuously.

**Day-1 terms:**
- The $149 is credited toward the first month of any Deploi plan bought within 60 days.
- Full refund if not delivered on time.
- No ranking, lead or revenue guarantee.
- Healthcare, legal and financial buyers get the same public-site audit only. No patient, client or account data is accepted.

**Your evenings:**
- **FE 1:** Stripe Payment Link + intake form + terms paragraph. Run the ClaimYours audit as the sample, labelled internal.
- **FE 2:** Production gate clicks (`docs/FOUNDER_ACTIONS.md` 1 to 3), then send 20 outreach emails.

## H2. Seven days (about 4 FE)

| FE | Work | Acceptance |
|---|---|---|
| 1 | FOUNDER_ACTIONS 1 to 3 (encryption key, rotate 2 secrets, Resend DNS); restore the preview database | Gate (a), (b), (d) true; the session re-checks |
| 1 | The session ships PR #21 (merge, migrations 058 to 066 with backup, deploy) | Production smoke test passes; rollback IDs recorded |
| 1 | FOUNDER_ACTIONS 5 to 9 (dev-store install, production app, settings, IP allowlist, listing) | Dev-store run of the 3 working agents shows Verified |
| 1 | Deliver audits; decide the 5 items in H7 | 2 or more paid audits delivered |

## H3. Thirty days (about 16 FE)

| FE | Work | Acceptance |
|---|---|---|
| 1 | Submit to the Shopify App Store | Status "In review" |
| 2 | Regulated-tenant lock (C7) with tests | A healthcare org cannot set autonomous publishing; an execute-time re-check refuses it |
| 1 | `AI_PROVIDER` on in production, paid tier, budget cap | `ai_usage` rows `measured`; budget refusal tested |
| 4 | Audit v0 (crawler + checks + PSI + public report page, rate-limited, cached) | 25-page cap; robots respected; SSRF tests pass; results match a manual audit on 3 sites |
| 2 | Growth plan in the catalog + Stripe live for non-Shopify buyers | Real $1 test charge refunded; webhook state correct |
| 2 | Wire Listing Writer + AI Visibility to the live store (no protected data) | Dev-store run Verified |
| 2 | Apply for GBP API access; submit the protected customer data request | Applications submitted |
| 2 | Deliver audits, then convert them | 5 paid audits, then 1 or more subscriptions |

## H4. Ninety days (about 48 FE)

- **Search Console connector:** 4 FE + Google verification.
- **WordPress publishing with verification:** 5 FE.
- **AI-answer sampling with methodology records:** 4 FE.
- **Weekly Growth report:** 2 FE.
- **Store paid plans on:** 2 FE + review.
- **Office track B with Twilio:** 4 FE + A2P wait.
- **Protected-data store agents:** 6 FE after approval.

Hold off on agency workspaces, social media, CRM follow-up and multi-location until there is paying demand.

## H5. Dependencies and risks

**Dependencies:**
- Shopify review gates Store revenue.
- Google verification gates GSC and GA4.
- GBP access requires profiles active 60+ days.
- A2P gates SMS.
- A model key and budget gate all content.

**Risks:**
- **Unrotated exposed secrets:** security.
- **A month of unshipped work diverging from production:** merge risk grows over time.
- **Founder time:** the single point of failure.
- **Commoditized Growth features at $99 or less** (F).
- **Healthcare PHI exposure** if lead and CRM features reach regulated tenants before the C7 lock.

## H6. Capability classification

| Bucket | Count | Capabilities |
|---|---|---|
| Already functional | **17** | Multi-tenant RLS; magic-link auth; self-serve org creation; plain-English agent creation; 3-level versioned grants; approval queue; verified correction engine (3 Store templates); audit/work log; command center; pause/revoke/delete; weekly summary generation; integration registry and health; SSRF-safe fetch + robots; Competitor Watcher; rate limits; metering + AI budgets (code); GDPR/uninstall/export/deletion/undo |
| Requires minor development | **10** | Growth plan + Stripe price; regulated-tenant lock; audit v0 technical checks; PSI/CrUX; Listing Writer + AI Visibility live wiring; business-fact store; `website` platform type; IndexNow; pricing-page consistency; Wikidata/GDELT lookups |
| Requires substantial development | **8** | Full growth assessment (competitor discovery for any URL); search-intent intelligence; content engine; WordPress publishing + verify; AI-answer sampling methodology; weekly Growth report; conversion analysis; agency multi-client workspaces |
| Requires external approval | **7** | Shopify App Store listing; Shopify protected customer data (6 agents); Google OAuth verification (GSC/GA4); GBP API access; Gmail/Microsoft send verification; Meta/Instagram app review; Twilio A2P 10DLC |
| Requires paid infrastructure | **5** | Production LLM; grounded AI-answer sampling (search API); keyword/SERP data; Twilio numbers and SMS; Resend at volume |
| Requires human-assisted delivery | **5** | $149 audit; managed onboarding; regulated content review; ClaimYours case study; founder click list for the production gate |
| Not currently feasible | **5** | Free unrestricted monitoring of consumer ChatGPT/Claude/Gemini/Perplexity/AI Overviews; guaranteed AI recommendations or rankings; reliable revenue attribution without CRM + analytics; all departments and connectors at once with one founder; PHI workflows (excluded by policy) |

## H7. Top 5 decisions only you can make

1. **Shopify billing at launch:** stay free as submitted, or submit with the paid Store plans now.
2. **Approve the $149 audit offer:** price, the 60-day credit, and the refund terms.
3. **Model provider and production AI budget:** which paid provider, and a monthly cap per org and in total.
4. **One price catalog:** confirm Store $79/$199/$499 and Growth as an add-on (not the brief's $99/$249/$499 standalone), and whether AI Visibility stays Pro-only.
5. **Regulated-tenant policy:** confirm forced approval + no-PHI as specified in C7, and whether healthcare is a launch target or comes after the lock. Also confirm and drop the care-table archive, due today.

---

*This file was written in a read-only assessment run. Product code, configuration, environment variables, migrations and deployments were not changed. External writes: none, except the git push of this commit.*
