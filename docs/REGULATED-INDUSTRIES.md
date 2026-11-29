# Regulated industries: rules and the 11 brief conflicts (2026-11-29)

## The decision

Founder decision 2026-11-29 (Decision 5):

- Healthcare, legal and financial businesses get **forced Approval Mode**.
- Deploi **never** handles patient data.
- Healthcare waits until forced Approval Mode is built and tested. As of commit `<filled in at close-out>` it is built and tested (`deploi-app/tests/compliance/regulated.test.ts`, 8 tests). Healthcare is still **not a sales target**: the $149 audit excludes it (Decision 2), and no healthcare outreach is planned.

## How it is enforced (code, not prompts)

**Classification.** `agencies.industry_class` is one of `general`, `healthcare`, `legal`, `financial` (migration `20261129000067`).

- It is set at sign-up (`/start` asks for the industry; `lib/platform/signup.ts`).
- A typed description can only make the class stricter: "home services" plus "dental clinic" becomes `healthcare` (`lib/compliance/regulated.ts` `classForSignup`).
- Staff can correct it in the database.

**Forced Approval Mode** applies at every place an agent system decides whether it may act alone:

| Agent system | Where | What happens for a regulated organization |
|---|---|---|
| Engine (store corrections) | `lib/agents/plan.ts` `qualifies()` | Blocker "regulated industry": every change goes to review |
| Any agent, at the moment of acting | `lib/engine/authorize.ts` `authorizeAgentAction()` | A "without asking" tier (`send_autonomous`) is refused with code `regulated` |
| Owner settings | `lib/autonomy/index.ts` `modeFor()`, `lib/autonomy/settings.ts` `setMode()` | Every action type reads `ask_first`; `act_and_tell` cannot be chosen |
| Pack loops (Office, phone, commerce) | `lib/events/loop.ts` `effectiveMode()` | `ask_first`, whatever autonomy level the owner gave the agent |
| Library agents | `lib/library/actions.ts`, `lib/library/switches.ts` `grantAutoRun()` | Existing auto-run grants are ignored; new ones are refused |

**No patient data.**
- `lib/products/index.ts` `enableProduct()` refuses the **Office** product for healthcare. Office reads inbound messages, CRM contacts and calls, and runs lead follow-up.
- The Shopify app reads only catalog and inventory data (5 install scopes in `shopify.app.production.toml`: no orders, customers or returns).
- The $149 audit uses only public website information and is not sold to healthcare, legal or financial businesses at all.

## The 11 conflicts from the brief (assessment section C7), resolved

| # | Brief § | Conflict | Resolution | Where |
|---|---|---|---|---|
| 1 | §6, §47 | Targets ABA, dental, home health and behavioral health first | Not launch targets. The first audit targets are home services, real estate and other non-regulated local businesses. Healthcare is excluded from the audit | `docs/growth-audit/`, site audit form blocks the three industries |
| 2 | §8, §38 | Autonomous Mode is generally available | Unavailable for regulated tenants at every decision point | Table above |
| 3 | §12 | ABA example queries ("Medicaid", "enroll my child") | Allowed only as public content topics. Never collected as lead data | Growth plan (Section 7) takes no inquiry data for regulated tenants |
| 4 | §14 | "Regulated content must receive *appropriate* review" | Replaced by mandatory approval of every published item | forced Approval Mode |
| 5 | §16 | Drafting review responses | Review replies for regulated tenants are approval-only. Replies never confirm someone is a patient or client; enforced by forced Approval Mode now, with a content check to add with the review-reply feature | Section 7 plan: `health_privacy` content-policy kind before any review-reply feature ships |
| 6 | §17 | Scheduling and autonomous social publishing | Approval-only for regulated tenants (no social publishing exists yet) | forced Approval Mode |
| 7 | §18, Sales Follow-Up Employee | Monitor incoming leads, send follow-ups, qualify inquiries, update the CRM | Excluded for healthcare: Office cannot be enabled. Legal and financial run under Approval Mode | `lib/products/index.ts` |
| 8 | §27, §28 | CRM and Gmail reading | Excluded for healthcare (Office is where the CRM and inbox connections live) | same |
| 9 | §31 | CMS/NPI data for "provider discovery" and outreach | Not built. Public data may inform market research; it is never used to target patients | policy; nothing to enforce yet |
| 10 | §42 | "*Primarily* use public business information" | "Only", for healthcare: public pages and aggregate analytics, nothing else | product rule above |
| 11 | §48 | ClaimYours is healthcare billing | Deploi audits only ClaimYours's public website. Never its claim or patient data | `docs/growth-audit/` worked example is getdeploi.com; ClaimYours is public-site only |

## What this does not claim

- Deploi does not claim HIPAA compliance and signs no BAA.
- Forced Approval Mode means a person approves every action. It does not make content legally reviewed: the business owner remains responsible for what they approve.
