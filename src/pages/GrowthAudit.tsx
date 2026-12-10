import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { BRAND, CONTACT_EMAIL } from '../lib/brand'
import { env } from '../lib/env'
import { useSeo } from '../hooks/useSeo'
import { Cards, PageHero, Section } from '../components/Page'
import { GROWTH_AUDIT } from '../lib/pricing'
import { classForSignup, SIGNUP_INDUSTRIES } from '../../deploi-app/lib/compliance/industry'

export const GROWTH_AUDIT_TITLE = `Growth Audit — ${BRAND}`

type Request = { business: string; website: string; industry: string; industryOther: string; email: string }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** null when the request may go ahead; otherwise what to tell the visitor. */
export function auditProblem(r: Request): string | null {
  if (!r.business.trim()) return 'Please enter your business name.'
  if (!/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(r.website.trim()) && !/^[^\s/]+\.[^\s]+$/.test(r.website.trim())) return 'Please enter your website address, for example example.com.'
  if (!r.industry) return 'Please choose your industry.'
  if (!EMAIL_RE.test(r.email.trim())) return 'Please enter a valid email address.'
  return null
}

/** Healthcare, legal and financial businesses are not offered the audit yet (founder decision 2026-11-29). */
export const isExcluded = (r: Pick<Request, 'industry' | 'industryOther'>) => GROWTH_AUDIT.excludedClasses.includes(classForSignup(r.industry, r.industryOther).cls)

export const paymentUrl = (link: string, email: string) => `${link}?prefilled_email=${encodeURIComponent(email.trim())}`

export default function GrowthAudit() {
  useSeo({ title: GROWTH_AUDIT_TITLE, description: `A hand-delivered ${GROWTH_AUDIT.price} audit of your business website, with ready-to-paste fixes. Delivered within ${GROWTH_AUDIT.deliveryDays} days.` })
  const [state, setState] = useState<'idle' | 'sending' | 'excluded' | 'requested'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [openedAt] = useState(() => Date.now())
  const link = env.growthAuditPaymentLink

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    const fd = new FormData(e.currentTarget)
    const r: Request = { business: String(fd.get('business') ?? ''), website: String(fd.get('website') ?? ''), industry: String(fd.get('industry') ?? ''), industryOther: String(fd.get('industry_other') ?? ''), email: String(fd.get('email') ?? '') }
    const problem = auditProblem(r)
    if (problem) { setError(problem); return }
    if (isExcluded(r)) { setState('excluded'); return }
    if (String(fd.get('company_url') ?? '') || Date.now() - openedAt < 2500) { setState('requested'); return } // bots: honeypot or too fast
    setState('sending')
    const industryLabel = SIGNUP_INDUSTRIES.find(o => o.value === r.industry)?.label ?? r.industry
    // the request reaches us by email (Formspree) so we can match the payment; payment itself happens on Stripe
    if (env.formspreeEndpoint) {
      try {
        await fetch(env.formspreeEndpoint, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ _subject: `Growth Audit request: ${r.business.trim()}`, business: r.business.trim(), website: r.website.trim(), industry: industryLabel, industry_other: r.industryOther.trim(), email: r.email.trim() }) })
      } catch { /* the payment page still collects the email and business details */ }
    } else if (!link) {
      window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Growth Audit request: ${r.business.trim()}`)}&body=${encodeURIComponent(`Business: ${r.business}\nWebsite: ${r.website}\nIndustry: ${industryLabel} ${r.industryOther}\nEmail: ${r.email}`)}`
    }
    if (link) { window.location.href = paymentUrl(link, r.email); return }
    setState('requested')
  }

  return (
    <div className="page">
      <PageHero eyebrow="Growth Audit" title={`See what's holding your website back. ${GROWTH_AUDIT.price}, one time.`}
        lead={`${GROWTH_AUDIT.delivery} You get a plain-English report on your website's speed, search basics, Google Business Profile, contact paths and reviews, plus a sampled check of how AI assistants answer questions about businesses like yours. Every finding comes with the exact fix, ready to paste.`} />
      <Section title="What you get" lead={<>Want a quick look first? <Link to="/aeo">Run the free AEO check</Link> on your homepage.</>}>
        <Cards cols={2} items={[
          { title: 'Speed and mobile', body: 'Checks from Google PageSpeed Insights, with the fixes that matter most.' },
          { title: 'Search basics', body: 'Page titles, descriptions and structured data, with replacement text written for you.' },
          { title: 'Getting found locally', body: 'Your Google Business Profile, reviews and replies, contact details and calls to action.' },
          { title: 'AI answers, sampled', body: 'A few AI assistant answers to questions your customers ask. A snapshot we observed on one day, not a ranking.' },
          { title: 'Your first five fixes', body: 'The five fixes we would do first, in order, each with the exact text or setting.' },
        ]} />
        <p className="muted pt">Delivered by email within {GROWTH_AUDIT.deliveryDays} days of payment. {GROWTH_AUDIT.refund} If you start any {BRAND} plan within {GROWTH_AUDIT.creditDays} days, the {GROWTH_AUDIT.price} is credited to it. We don't promise rankings, leads or revenue: the audit shows what we found and how to fix it.</p>
      </Section>
      <Section id="request" title={`Get a ${GROWTH_AUDIT.price} Growth Audit`} tone="alt">
        {state === 'excluded' ? (
          <div className="confirmation" role="status" data-testid="audit-excluded">
            <h3>Not available yet for your industry.</h3>
            <p>Thank you for your interest. We are not offering the Growth Audit to healthcare, legal or financial businesses yet, because those industries need extra review we haven't finished. Nothing was charged and nothing was sent. <Link to="/contact">Contact us</Link> if you'd like to hear when it opens.</p>
          </div>
        ) : state === 'requested' ? (
          <div className="confirmation" role="status" data-testid="audit-requested">
            <h3>Request received.</h3>
            <p>Thank you. We'll email you a secure payment link within 1 business day. Your audit is delivered within {GROWTH_AUDIT.deliveryDays} days of payment.</p>
          </div>
        ) : (
          <form className="form form-wide" onSubmit={onSubmit} noValidate aria-label="Growth Audit request" data-testid="audit-form">
            <div className="field-row">
              <div className="field"><label htmlFor="ga-business">Business name</label><input id="ga-business" name="business" type="text" autoComplete="organization" required maxLength={120} /></div>
              <div className="field"><label htmlFor="ga-website">Website</label><input id="ga-website" name="website" type="text" inputMode="url" placeholder="example.com" required maxLength={300} /></div>
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="ga-industry">Industry</label>
                <select id="ga-industry" name="industry" required defaultValue="">
                  <option value="" disabled>Choose one</option>
                  {SIGNUP_INDUSTRIES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="field"><label htmlFor="ga-industry-other">If something else, what do you do?</label><input id="ga-industry-other" name="industry_other" type="text" maxLength={120} /></div>
            </div>
            <div className="field"><label htmlFor="ga-email">Email</label><input id="ga-email" name="email" type="email" autoComplete="email" required maxLength={200} /></div>
            <div className="hp" aria-hidden="true"><label htmlFor="ga-company-url">Leave this empty</label><input id="ga-company-url" name="company_url" type="text" tabIndex={-1} autoComplete="off" /></div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary" disabled={state === 'sending'}>{link ? `Continue to secure payment (${GROWTH_AUDIT.price})` : 'Request my audit'}</button>
            <p className="muted">{link ? 'Payment is taken by Stripe. ' : ''}Not available yet for healthcare, legal or financial businesses. We never ask for passwords, and we never ask for patient or client information.</p>
          </form>
        )}
      </Section>
    </div>
  )
}
