# Founder checklist: every click only you can do (2026-11-29)

This replaces the ordered steps in `FOUNDER_ACTIONS.md`. Do the steps in order.

- **Never paste a secret into chat.** Paste it only into the field the step names.
- **Deadline:** "before Dec 9" means it needs the Shopify CLI login, which expires on Dec 9, or it unblocks something that does.
- **What I read on 2026-11-29**, so you know where you stand:
  - **Vercel:** variable names and dates only. Sensitive values come back empty; nothing was decrypted.
  - **DNS:** dns.google lookups.
  - **dev.getdeploi.com harness:** fingerprints only.

| # | Step | When | Status on 2026-11-29 |
|---|---|---|---|
| A | Shopify dev secret into Vercel | **before Dec 9** | NOT DONE: dev.getdeploi.com reads fingerprint `0b74592c97` (38 chars), not `a56713f218` |
| B | Create the production app "Deploi" + CLI access | **before Dec 9** | NOT DONE |
| C | IP allowlist on both apps | **before Dec 9** (before submit) | unknown: only visible in the Dev Dashboard |
| D | Production Shopify keys in Vercel | **before Dec 9** (needs B) | NOT DONE: no `SHOPIFY_*` variable on Production |
| E | Production encryption key | anytime | **PRESENT**: `CREDENTIALS_ENCRYPTION_KEY` (Production, Sensitive), created 2026-11-24 01:39 UTC. You only need to confirm one thing (below) |
| F | Rotate the 2 exposed secrets | anytime (gate) | NOT CONFIRMED |
| G | Resend DNS at Squarespace | anytime (gate) | PARTLY: the root DKIM record exists. `send` still points at another provider. Nothing exists under `agents.` |
| H | Anthropic API key | anytime (gate) | NOT DONE: no AI key on any environment |
| I | Supabase access for this session | anytime (gate) | Preview database is **reachable again** (harness query worked today). This session's Supabase token is **rejected** ("Invalid access token") |
| J | Production Stripe keys | anytime (gate) | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` are on Production, while `BILLING_MODE` is gone |
| K | Stripe live mode + the $149 Payment Link | anytime | NOT DONE |

---

## A. Shopify secret fix (before Dec 9)

1. dev.shopify.com → **Apps** → **Deploi (dev)** → **Settings** → **Client credentials**.
2. If there are two secrets, copy the **newest** one: Reveal → Copy.
3. vercel.com → team **JamesAi** → **deploi-app** → **Settings** → **Environment Variables** → find `SHOPIFY_API_SECRET` (environment **Preview**, no branch) → **⋯ → Edit** → paste → **Save**.
   - Edit the existing row; do not add a second one.
4. Back in Shopify, on the same Client credentials screen, **Revoke** the older secret.
5. Tell the session **"A done"**. I redeploy the Preview and read the fingerprint. Done = it reads `a56713f218`.

## B. Create the production Shopify app "Deploi" (before Dec 9)

1. dev.shopify.com → **Apps** → **Create app** → **Start from Dev Dashboard** → name **Deploi** → **Create**.
2. dev.shopify.com → **Settings** → **Service accounts**:
   - Open the account whose token this session uses (`SHOPIFY_SERVICE_ACCOUNT_TOKEN`).
   - Give it **App development** access to **Deploi**, including deploying versions. If there is a "create apps" toggle, turn it on too.
3. Send me the **Client ID** of Deploi. It is public, so chat is fine.
- **Done looks like:** Apps lists both **Deploi (dev)** and **Deploi**.

## C. IP allowlist on both apps (before Dec 9)

Do this on **Deploi (dev)** first, then repeat it on **Deploi**:

1. dev.shopify.com → the app → **Settings** → **IP allowlist** → **Manage**.
2. **ASNs:** add `16509` and `14618`. These are Amazon's networks, where Vercel's functions call from. **Countries:** United States.
3. **Save** → **Test against recent traffic** → **Run test**. It should report that nothing would have been blocked.
4. Leave **Enforce** **off**. I tell you when to turn it on, after the production smoke test.
5. Add a dated line under "Your confirmations" at the bottom of this file: `C done <date>`.

## D. Production Shopify keys in Vercel (before Dec 9, after B)

Vercel → deploi-app → Settings → Environment Variables → **Add**. Environment **Production** only for every row:

| Key | Value | Type |
|---|---|---|
| `SHOPIFY_API_KEY` | Client ID of **Deploi** (from B) | Plain |
| `SHOPIFY_API_SECRET` | Client secret of **Deploi** (dev.shopify.com → Deploi → Settings → Client credentials) | **Sensitive** |
| `SHOPIFY_APP_URL` | `https://app.getdeploi.com` | Plain |
| `SHOPIFY_API_VERSION` | `2026-10` | Plain |
| `SHOPIFY_APP_HANDLE` | `deploi` | Plain |
| `SHOPIFY_SCOPES` | `read_products,write_products,read_inventory,read_locations` | Plain |
| `SHOPIFY_OPTIONAL_SCOPES` | `read_publications,write_publications` | Plain |
| `BILLING_REQUIRED` | `false` | Plain |
| `EMAIL_LIVE_SENDS` | `off` | Plain |

**Do not redeploy.** These take effect at the ship step.

The two scope lines match the narrowed `shopify.app.production.toml` on this branch: only the 3 launch agents. No orders, customers or returns.

## E. Production encryption key (anytime): already present, one confirmation

- **What exists:** `CREDENTIALS_ENCRYPTION_KEY` (Production, Sensitive), created 2026-11-24 01:39 UTC. `CREDENTIALS_KEY_ID=prod-k1` is beside it.
- **Confirm one thing:** it was generated fresh, not copied from a Preview key. Add this line under "Your confirmations":
  `E: prod key was generated fresh on 2026-11-24`.
- **If it was a copy,** replace it:
  1. Generate a new value on your computer: `openssl rand -base64 32`, or a password manager set to 32 random bytes, base64.
  2. Vercel → `CREDENTIALS_ENCRYPTION_KEY` (Production) → Edit → paste → Save.
  3. Save a copy in your password manager as "Deploi prod-k1".
  - Nothing in production is encrypted with it yet: production has never had Shopify keys.

## F. Rotate both exposed secrets (anytime, gate)

1. **Vercel protection-bypass secret.**
   - Vercel → **deploi-app** → **Settings** → **Deployment Protection** → **Protection Bypass for Automation** → **Regenerate** (or delete and create one).
   - Do the same on **deploi-site** if it has one.
2. **Deploi (dev) client secret.** This is step A: a new secret in Vercel and the old one revoked in Shopify. If you did A after the leak, it counts.
3. Add the line `F: bypass regenerated + dev client secret rotated <date>` under "Your confirmations".
   - I can't see either secret, so this line is the evidence.
   - After it, I confirm the new Preview fingerprint and check that a request with no bypass gets 401/403 on a protected preview.

## G. Resend DNS for getdeploi.com (anytime, gate)

**What I found today:**
- `resend._domainkey.getdeploi.com` TXT exists.
- `send.getdeploi.com` is a **CNAME to `send.forge.rmta.net`**, another mail provider.
- `agents.getdeploi.com` does not exist.
- The Resend account behind the **Preview** `RESEND_API_KEY` lists **0 domains**. Either the domain was added in a different Resend account, or it was never added.

**Steps:**

1. resend.com → log in to the account whose API key you put in Vercel → **Domains**.
   - If `getdeploi.com` isn't listed, **Add domain** → `getdeploi.com`.
   - Then **Add domain** → `agents.getdeploi.com`, and turn on **Receiving** for it.
2. Squarespace → **Domains** → getdeploi.com → **DNS** → **Custom records**:
   - **Delete** the `send` CNAME (`send.forge.rmta.net`). A CNAME can't share a name with the MX and TXT records Resend needs.
   - **Add exactly what Resend shows.** It normally looks like this; copy the region and values from Resend, not from here:

| Host | Type | Value | Priority |
|---|---|---|---|
| `resend._domainkey` | TXT | the key Resend shows. If the existing record differs, replace it | — |
| `send` | MX | `feedback-smtp.<region>.amazonses.com` | 10 |
| `send` | TXT | `v=spf1 include:amazonses.com ~all` | — |
| `resend._domainkey.agents` | TXT | the key Resend shows for agents.getdeploi.com | — |
| `send.agents` | MX | `feedback-smtp.<region>.amazonses.com` | 10 |
| `send.agents` | TXT | `v=spf1 include:amazonses.com ~all` | — |
| `agents` | MX | the inbound host Resend shows under Receiving | as shown |
| `_dmarc.agents` | TXT | `v=DMARC1; p=none; rua=mailto:support@getdeploi.com` | — |

   - **Do not touch** the root `@` MX (Mailgun), the root SPF or the root `_dmarc`.
3. In Resend, click **Verify** on both domains and wait until both show **Verified**.
4. Vercel → deploi-app → **Production**: add `AGENT_MAIL_DOMAIN=agents.getdeploi.com` (Plain) and `SYSTEM_MAIL_DOMAIN=getdeploi.com` (Plain). `RESEND_API_KEY` is already there.
5. Tell me **"G done"**. I check with DNS lookups and the Resend status read.

## H. Anthropic API key (anytime, gate)

1. console.anthropic.com → **Settings** → **API keys** → **Create key**. Name it `deploi-production`, in a workspace used only by Deploi.
2. Optional, and recommended as a second safety net: in that workspace, set a monthly **spend limit** of **$100**. The code enforces $100 on its own; this is a second ceiling at Anthropic.
3. Vercel → deploi-app → **Production** only:

| Key | Value | Type |
|---|---|---|
| `ANTHROPIC_API_KEY` | the key | **Sensitive** |
| `AI_PROVIDER` | `anthropic` | Plain |
| `AI_MODEL_ROUTINE` | `claude-haiku-5-5` | Plain |
| `AI_MODEL_COMPLEX` | `claude-opus-5-5` | Plain |
| `AI_PRICES` | `{"claude-haiku-5-5":{"input":0.1,"output":0.5},"claude-opus-5-5":{"input":4,"output":20}}` | Plain |

- **Why the model names are variables:** the code deliberately contains no model names (a test enforces it). A model with no price is refused, so cost can always be computed.
- **The $100 platform cap is in the code** (`PLATFORM_AI_HARD_CAP_USD`). `AI_PLATFORM_MONTHLY_USD` can only *lower* it, never raise it.
- **Preview: add nothing.** Previews stay `AI_PROVIDER=off`.

## I. Supabase access (anytime, gate)

- **Preview database:** it answered a query on 2026-11-29, so nothing to do unless supabase.com shows **deploi-preview** as Paused. In that case: supabase.com → project **deploi-preview** → **Restore**.
- **What I need:** a Supabase **account access token**, so I can list and (after your OK) apply production migrations over HTTPS.
  1. supabase.com/dashboard/account/tokens → **Generate new token** → name `claude-deploi-2026-11`. It starts with `sbp_`. **Not** a project API key.
  2. Save it in the secure form this session shows you, or: claude.ai → Settings → Environments → **claimyours-deploy** → Network secrets → `api.supabase.com` → header `Authorization`, value `Bearer <token>`.
  3. **Done looks like:** I list projects without "Invalid access token".

## J. Production Stripe keys (anytime, gate)

At launch, Office billing is not sold and the $149 audit uses a Payment Link, which needs no code. So Production should carry no Stripe secrets.

1. Vercel → deploi-app → Environment Variables:
   - **Delete** `STRIPE_WEBHOOK_SECRET` (the Production row).
   - **Delete** `STRIPE_SECRET_KEY` (the Production row).
   - Open `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` → Edit → untick **Production**, leaving Preview.
2. Leave the Preview rows alone; they drive Stripe test mode on previews.
3. **Do not redeploy.**
4. Later, when you sell Office plans, add live-mode values from a **live** webhook endpoint at `https://app.getdeploi.com/api/billing/stripe/webhook`, plus `BILLING_MODE=live`.

## K. Stripe live mode and the $149 Payment Link (anytime)

1. dashboard.stripe.com → **Activate payments**, for **James Investments and Real Estate Holdings LLC**: EIN, address, bank account, statement descriptor `DEPLOI`. Confirm the exact legal-name casing on the Ohio filing.
2. Switch to **Live mode** → **Product catalog** → **Add product**:
   - **Name:** `Deploi Growth Audit`
   - **Description:** `A hand-delivered audit of your business website: speed, search basics, Google Business Profile, contact paths, reviews and a sampled check of AI answers, with ready-to-paste fixes. Delivered within 7 days. No ranking, lead or revenue guarantees.`
   - **Price:** `149.00 USD`, **One time**. Tax behavior per your accountant.
3. **Payment Links** → **Create** → the product, quantity fixed at 1:
   - **Collect:** customer email (required), plus custom fields "Business name" (text) and "Website" (text).
   - **After payment:** show a confirmation page with the text below.
   - **Custom text near the Pay button (refund terms):** `Delivered by email within 7 days of payment. If we don't deliver within 7 days, you get a full refund. If you start any Deploi plan within 60 days, the $149 is credited to it. Not available for healthcare, legal or financial businesses at this time. No ranking, lead or revenue guarantees.`
   - **Confirmation page text:** `Thanks, your Deploi Growth Audit is booked. We'll email you within 1 business day to confirm your details, and deliver your audit within 7 days.`
4. Send me the Payment Link URL (`https://buy.stripe.com/...`). It is public. I put it into the site's audit page.

---

## Your confirmations
(add dated lines here)
