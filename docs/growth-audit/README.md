# Deploi Growth Audit kit

The $149 Growth Audit (founder decision 2, 2026-11-29) is sold through a Stripe Payment Link and delivered by hand by the
founder, with Claude. The customer gets the audit within 7 days or a full refund, and the $149 is credited toward any plan
started within 60 days. Healthcare, legal and financial businesses are excluded for now.

| File | What it is |
|---|---|
| `CHECKLIST.md` | The repeatable audit, about 90 minutes, free tools only |
| `REPORT_TEMPLATE.md` | The report the customer receives: evidence → why → exact fix → what the Growth Employee would do |
| `EXAMPLE_getdeploi.com_2026-11-29.md` | The worked example on our own site, with real findings; evidence is in `evidence-getdeploi-2026-11-29/` |
| `OUTREACH.md` | A one-paragraph outreach message with a CAN-SPAM footer |
| `PRICING.md` | Why the Growth Employee add-on is $149 a month: cost per customer and target margin |

**How an order flows**
1. A visitor fills in getdeploi.com/growth-audit (business, website, industry, email). The app stores a prospect with
   `service_interest = 'growth_audit'` (`/api/public/audit-request`, migration 068). Regulated industries get "not available yet".
2. The visitor pays on the Stripe Payment Link (`VITE_AUDIT_PAYMENT_LINK` on the deploi-site project). Until that link is set,
   the page says we will email one.
3. You run `CHECKLIST.md`, write the report from `REPORT_TEMPLATE.md`, and send it within 7 days, or refund it in Stripe.
4. If they start a plan within 60 days, credit $149 on their first invoice. In Stripe, use a one-time coupon.
