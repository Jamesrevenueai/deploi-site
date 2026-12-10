import { env } from './env'

/**
 * The $149 Deploi Growth Audit request, exactly as the app's /api/public/audit-request receives it. No password or
 * key field. Healthcare, legal and financial businesses are told politely that audits are not available yet (here,
 * in the API and in the database). Payment happens on the Stripe Payment Link (VITE_AUDIT_PAYMENT_LINK) after the
 * request is saved; until the link is set, the confirmation says we will email one.
 */
export type AuditIndustry = 'retail' | 'home_services' | 'professional_services' | 'hospitality' | 'real_estate' | 'other' | 'healthcare' | 'legal' | 'financial'
export const AUDIT_INDUSTRIES: { value: AuditIndustry; label: string }[] = [
  { value: 'retail', label: 'Shop or online store' },
  { value: 'home_services', label: 'Home services or trades' },
  { value: 'professional_services', label: 'Professional or business services' },
  { value: 'hospitality', label: 'Restaurant, café or hospitality' },
  { value: 'real_estate', label: 'Real estate or property' },
  { value: 'healthcare', label: 'Healthcare, dental or therapy' },
  { value: 'legal', label: 'Legal' },
  { value: 'financial', label: 'Financial, insurance or accounting' },
  { value: 'other', label: 'Something else' },
]
export const EXCLUDED_INDUSTRIES: AuditIndustry[] = ['healthcare', 'legal', 'financial']
export const NOT_AVAILABLE_TEXT = "Thanks for your interest. Audits aren't available yet for healthcare, legal or financial businesses: these need extra safeguards we are still building. Leave your email at support@getdeploi.com and we'll tell you when they are."

export type AuditPayload = { business: string; website_url: string; industry: AuditIndustry; email: string; name?: string; message?: string; website: string; elapsed_ms?: number }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
/** A website as typed ("example.com", "www.example.com/") becomes an https URL. */
export function normalizeWebsite(v: string): string | null {
  const t = v.trim()
  if (!t) return null
  const withScheme = /^https?:\/\//i.test(t) ? t : `https://${t}`
  return /^https?:\/\/[^\s/]+\.[^\s]+/i.test(withScheme) ? withScheme.slice(0, 500) : null
}

export function auditPayload(fd: FormData): AuditPayload | { error: string } | { excluded: true } {
  const s = (k: string) => String(fd.get(k) ?? '').trim()
  const industry = AUDIT_INDUSTRIES.find(i => i.value === s('industry'))?.value
  if (!s('business')) return { error: 'Please enter your business name.' }
  const site = normalizeWebsite(s('website_url'))
  if (!site) return { error: 'Please enter your website, for example yourbusiness.com.' }
  if (!industry) return { error: 'Please choose your industry.' }
  if (EXCLUDED_INDUSTRIES.includes(industry)) return { excluded: true }
  if (!EMAIL_RE.test(s('email'))) return { error: 'Please enter a valid email.' }
  return { business: s('business'), website_url: site, industry, email: s('email'), name: s('name') || undefined, message: s('message') || undefined, website: s('website') }
}

export const auditRequestUrl = (cfg: { appApiUrl: string } = env) => (cfg.appApiUrl ? `${cfg.appApiUrl}/api/public/audit-request` : '')
/** The Stripe Payment Link the founder creates (decision 2). Empty until it is set. */
export const auditPaymentLink = (cfg: { growthAuditPaymentLink: string } = env) => (/^https:\/\/(buy\.stripe\.com|checkout\.stripe\.com)\//.test(cfg.growthAuditPaymentLink) ? cfg.growthAuditPaymentLink : '')

export async function submitAuditRequest(p: AuditPayload, opts: { fetchImpl?: typeof fetch; url?: string } = {}): Promise<{ ok: true }> {
  const url = opts.url ?? auditRequestUrl()
  if (!url) throw new Error('Requests are not open yet. Please email support@getdeploi.com.')
  const res = await (opts.fetchImpl ?? fetch)(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p) })
  if (res.status === 422) throw new Error(NOT_AVAILABLE_TEXT)
  if (!res.ok) throw new Error(res.status === 429 ? 'Too many attempts. Please try again in a few minutes.' : 'We could not send that. Please try again, or email support@getdeploi.com.')
  return { ok: true }
}
