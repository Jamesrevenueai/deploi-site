import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { BRAND, CONTACT_EMAIL } from '../lib/brand'
import { useSeo } from '../hooks/useSeo'
import { Cards, PageHero, Section } from '../components/Page'
import { Icon } from '../lib/icons'
import { GROWTH_AUDIT } from '../lib/pricing'
import { AUDIT_INDUSTRIES, NOT_AVAILABLE_TEXT, auditPaymentLink, auditPayload, submitAuditRequest } from '../lib/audit'

/** What the audit looks at. Free, public tools only; the AI-answer check is a sampled observation, not a ranking. */
export const AUDIT_CHECKS = [
  { title: 'Speed and mobile', body: 'How fast your pages load on a phone, measured with Google PageSpeed Insights, and what slows them down.' },
  { title: 'Google Business Profile', body: 'Whether your profile is found, complete and matches your website: hours, phone, services, photos.' },
  { title: 'Titles, descriptions and schema', body: 'What search engines and AI assistants read about each page, and the exact text to fix it.' },
  { title: 'Contact and calls to action', body: 'How easy it is to call, book or ask for a quote from every page, on a phone.' },
  { title: 'Reviews and replies', body: 'How many reviews you have, how recent they are, and which ones still need a reply.' },
  { title: 'Service and location pages', body: 'Whether each service and area you cover has a page people (and AI assistants) can find.' },
  { title: 'AI answers, sampled', body: 'We ask AI assistants a few questions your customers might ask and note whether you come up. A sample, not a ranking.' },
]

function RequestForm() {
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'excluded'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [openedAt] = useState(() => Date.now())
  const pay = auditPaymentLink()
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    const p = auditPayload(new FormData(e.currentTarget))
    if ('excluded' in p) { setStatus('excluded'); return }
    if ('error' in p) { setError(p.error); return }
    setStatus('sending')
    try { await submitAuditRequest({ ...p, elapsed_ms: Date.now() - openedAt }); setStatus('done') } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.'
      if (msg === NOT_AVAILABLE_TEXT) { setStatus('excluded'); return }
      setStatus('idle'); setError(msg)
    }
  }
  if (status === 'excluded') return (
    <div className="confirmation" role="status" data-testid="audit-not-available">
      <h3>Not available yet</h3>
      <p>{NOT_AVAILABLE_TEXT}</p>
    </div>
  )
  if (status === 'done') return (
    <div className="confirmation" role="status" data-testid="audit-requested">
      <div className="check" aria-hidden="true"><Icon.Check width={22} height={22} /></div>
      <h3>Got it. One step left.</h3>
      {pay
        ? <><p>Pay {GROWTH_AUDIT.price} to book your audit. It arrives within {GROWTH_AUDIT.deliveryDays} days of payment.</p><a className="btn btn-primary" href={pay} data-testid="audit-pay">Pay {GROWTH_AUDIT.price} securely with Stripe</a></>
        : <p data-testid="audit-pay-pending">We will email you a secure Stripe payment link within one business day. Your audit arrives within {GROWTH_AUDIT.deliveryDays} days of payment.</p>}
      <p className="muted">{GROWTH_AUDIT.refund} {GROWTH_AUDIT.credit}</p>
    </div>
  )
  return (
    <form className="form form-wide" onSubmit={onSubmit} noValidate aria-label="Request a Growth Audit">
      <div className="field-row">
        <div className="field"><label htmlFor="ga-business">Business name</label><input id="ga-business" name="business" autoComplete="organization" required /></div>
        <div className="field"><label htmlFor="ga-site">Website</label><input id="ga-site" name="website_url" inputMode="url" autoComplete="url" placeholder="yourbusiness.com" required /></div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="ga-industry">Industry</label>
          <select id="ga-industry" name="industry" defaultValue="" required>
            <option value="">Choose one</option>
            {AUDIT_INDUSTRIES.map(i => <option key={i.value} value={i.value}>{i.label}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="ga-email">Email</label><input id="ga-email" name="email" type="email" autoComplete="email" required /></div>
      </div>
      <div className="field"><label htmlFor="ga-name">Your name<span className="optional">(optional)</span></label><input id="ga-name" name="name" autoComplete="name" /></div>
      <div className="field"><label htmlFor="ga-message">Anything we should look at first?<span className="optional">(optional)</span></label><textarea id="ga-message" name="message" placeholder="e.g. we get calls but few website bookings" /></div>
      <div className="hp" aria-hidden="true"><label htmlFor="ga-website">Leave this field empty</label><input id="ga-website" name="website" tabIndex={-1} autoComplete="off" /></div>
      <p className="form-notice">Never send passwords or API keys through this form. We only look at public information about your business.</p>
      <button type="submit" className="btn btn-primary" disabled={status === 'sending'}>{status === 'sending' ? 'Sending…' : `Request my ${GROWTH_AUDIT.price} audit`}</button>
      {error && <div className="form-error" role="alert">{error}</div>}
    </form>
  )
}

export default function GrowthAudit() {
  useSeo({ title: `${GROWTH_AUDIT.name} — ${BRAND}`, description: `A ${GROWTH_AUDIT.price} hand-delivered review of how your business shows up online, with the exact fixes, within ${GROWTH_AUDIT.deliveryDays} days. Full refund if it's late.` })
  return (
    <div className="page">
      <PageHero eyebrow={`${GROWTH_AUDIT.name} · ${GROWTH_AUDIT.price}`} title="See exactly what to fix to get found." lead={`A plain-English review of how your business shows up on Google, on your website and in AI assistants, with the exact fixes, ready to paste. Delivered within ${GROWTH_AUDIT.deliveryDays} days. ${GROWTH_AUDIT.delivery}`}>
        <a href="#request" className="btn btn-primary">Get a {GROWTH_AUDIT.price} Growth Audit</a>
      </PageHero>
      <Section title="What we check" lead="Every finding comes with the evidence, why it matters and the exact fix."><Cards items={AUDIT_CHECKS} cols={3} /></Section>
      <Section title="The terms" tone="alt">
        <ul className="terms" data-testid="audit-terms">
          <li>{GROWTH_AUDIT.price}, one time. Delivered within {GROWTH_AUDIT.deliveryDays} days of payment.</li>
          <li>{GROWTH_AUDIT.refund}</li>
          <li>{GROWTH_AUDIT.credit}</li>
          <li>We don&apos;t promise rankings, leads or revenue. We show you what we found and how to fix it.</li>
          <li>{GROWTH_AUDIT.excludedNote}</li>
        </ul>
      </Section>
      <Section id="request" title="Request your audit" lead="Tell us where to look. Payment comes next, on a secure Stripe page.">
        <RequestForm />
        <p className="muted pt">Questions first? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> · <Link to="/pricing">Pricing</Link></p>
      </Section>
    </div>
  )
}
