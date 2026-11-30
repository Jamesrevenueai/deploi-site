import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { BRAND } from '../lib/brand'
import { useSeo } from '../hooks/useSeo'
import { Cards, PageHero, Section } from '../components/Page'
import { GROWTH_AUDIT } from '../lib/pricing'
import { AI_CRAWLERS, type AeoReport, type Status } from '../lib/aeo-checks'

export const AEO_TITLE = `Free AEO check: is your website ready for AI answers? — ${BRAND}`

const BADGE: Record<Status, { label: string; bg: string; fg: string }> = {
  fail: { label: 'Fix this', bg: '#FEE2E2', fg: '#991B1B' },
  warn: { label: 'Improve', bg: '#FEF3C7', fg: '#92400E' },
  pass: { label: 'Good', bg: '#DCFCE7', fg: '#166534' },
  info: { label: 'Note', bg: '#EEF2FF', fg: '#3730A3' },
}

/** Calls the site's own function. Injected in tests. */
export async function requestCheck(url: string, fetchImpl: typeof fetch = fetch): Promise<{ ok: true; report: AeoReport } | { ok: false; error: string }> {
  try {
    const r = await fetchImpl('/api/aeo-check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) })
    const j = await r.json().catch(() => null) as { ok?: boolean; report?: AeoReport; error?: string } | null
    if (j?.ok && j.report) return { ok: true, report: j.report }
    return { ok: false, error: j?.error ?? 'The check did not finish. Please try again.' }
  } catch {
    return { ok: false, error: 'The check could not be reached. Please try again in a moment.' }
  }
}

export function Report({ report }: { report: AeoReport }) {
  const fixes = report.findings.filter(f => f.status === 'fail' || f.status === 'warn')
  return (
    <div data-testid="aeo-report" className="aeo-report" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 32, alignItems: 'center', justifyContent: 'flex-start', textAlign: 'left', width: '100%', boxSizing: 'border-box' }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#4F46E5' }}>AEO readiness</div>
          <div data-testid="aeo-score" style={{ fontSize: 56, fontWeight: 800, lineHeight: 1 }}>{report.score}<span style={{ fontSize: 22, color: '#3730A3' }}>/100</span></div>
          <div style={{ fontWeight: 700 }}>{report.grade}</div>
        </div>
        <div style={{ flex: '1 1 320px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {report.categories.filter(c => c.max > 0).map(c => (
            <div key={c.key}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14 }}><span>{c.label}</span><span>{Math.round((c.score / c.max) * 100)}%</span></div>
              <div style={{ height: 8, borderRadius: 999, background: '#E0E7FF' }}><div style={{ height: 8, borderRadius: 999, width: `${(c.score / c.max) * 100}%`, background: '#4F46E5' }} /></div>
            </div>
          ))}
        </div>
      </div>
      <p className="muted">Checked {new URL(report.url).host} on {new Date(report.checkedAt).toLocaleString()}. This score measures how ready your homepage is for AI assistants to read and cite: things you control. It is not a ranking and doesn&apos;t predict whether any assistant will recommend you.</p>
      <h3 style={{ margin: 0 }}>{fixes.length ? `${fixes.length} thing${fixes.length === 1 ? '' : 's'} to fix` : 'Nothing to fix on the homepage'}</h3>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {report.findings.map(f => (
          <li key={f.id} className="card" data-status={f.status} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: BADGE[f.status].bg, color: BADGE[f.status].fg }}>{BADGE[f.status].label}</span>
              <strong>{f.title}</strong>
            </div>
            <span style={{ fontSize: 15 }}>{f.detail}</span>
            {f.fix && <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 13, background: '#F5F7FF', border: '1px solid #E0E7FF', borderRadius: 10, padding: 10 }}><strong>How to fix: </strong>{f.fix}</pre>}
          </li>
        ))}
      </ul>
      <div className="card" style={{ background: '#EEF2FF' }}>
        <h3 style={{ marginTop: 0 }}>Want the full picture?</h3>
        <p style={{ margin: '0 0 12px' }}>This free check reads your homepage. The {GROWTH_AUDIT.price} {GROWTH_AUDIT.name} goes through your whole site, your Google Business Profile and reviews, and samples real answers from ChatGPT, Perplexity and Google for the questions your customers ask. You get every fix written out, delivered within {GROWTH_AUDIT.deliveryDays} days.</p>
        <Link className="btn btn-primary" to="/growth-audit">Get the full {GROWTH_AUDIT.price} audit</Link>
      </div>
    </div>
  )
}

export default function Aeo() {
  useSeo({ title: AEO_TITLE, description: 'Free AEO check: see how ready your website is for ChatGPT, Perplexity, Claude and Google AI answers, with the exact fixes. Answer engine optimization explained in plain words.' })
  const [state, setState] = useState<'idle' | 'checking'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<AeoReport | null>(null)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const url = String(new FormData(e.currentTarget).get('url') ?? '').trim()
    if (!url) { setError('Please enter your website address.'); return }
    setError(null); setReport(null); setState('checking')
    const r = await requestCheck(url)
    setState('idle')
    if (r.ok) setReport(r.report); else setError(r.error)
  }

  return (
    <div className="page">
      <PageHero eyebrow="Free AEO check" title="Is your website ready for AI answers?" lead="More customers now ask ChatGPT, Perplexity, Claude or Google's AI for a recommendation instead of scrolling search results. Enter your website and see, in about 20 seconds, whether those assistants can read it, understand your business and quote you, with the exact fixes." />

      <Section id="check" title="Check your website" tone="alt">
        <form onSubmit={onSubmit} aria-label="AEO check" data-testid="aeo-form" className="form form-wide" noValidate>
          <div className="field"><label htmlFor="aeo-url">Your website</label><input id="aeo-url" name="url" type="text" inputMode="url" placeholder="yourbusiness.com" autoComplete="url" required maxLength={300} /></div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={state === 'checking'}>{state === 'checking' ? 'Checking… (about 20 seconds)' : 'Check my site free'}</button>
          <p className="muted">Free, no sign-up. We read only your public homepage, robots.txt and sitemap. Nothing is stored.</p>
        </form>
      </Section>

      {report && <Section id="report" title={`Your AEO readiness: ${report.grade}`}><Report report={report} /></Section>}

      <Section title="What is AEO?" lead="Answer engine optimization: making your business easy for AI assistants to find, understand and recommend.">
        <Cards cols={2} items={[
          { title: 'Search used to be ten blue links', body: 'Now people ask: "Who fixes AC fast near me?" or "Which dentist takes my insurance?" The assistant answers with a few names. AEO is about being one of the businesses it can confidently name.' },
          { title: 'Assistants answer from what they can read', body: 'If their crawlers are blocked, your text only appears after JavaScript runs, or your services, prices and areas aren\'t written down plainly, there is nothing for them to quote.' },
          { title: 'Structure beats guesswork', body: 'Structured data (schema.org) states your name, services, location and phone in a form machines read exactly. Real questions with direct answers give assistants something to cite.' },
          { title: 'Trust comes from consistency', body: 'Your name, address and phone should match everywhere: your site, Google Business Profile and directories. Reviews and replies show you are active and real.' },
        ]} />
      </Section>

      <Section title="What the free check looks at" tone="alt">
        <Cards cols={3} items={[
          { title: 'AI crawlers can get in', body: `Whether your robots.txt lets ${AI_CRAWLERS.map(c => c.name).join(', ')} read your site.` },
          { title: 'Readable without JavaScript', body: 'Whether your main text and heading are in the HTML your server sends, which is what many AI crawlers read.' },
          { title: 'Structured data and answers', body: 'Whether schema.org data describes your business, and whether customer questions are answered on the page.' },
          { title: 'Who you are and how to reach you', body: 'A machine-readable phone number, your address or service area, and share previews.' },
          { title: 'Search basics', body: 'Page title, description, canonical and sitemap, still the foundation AI search builds on.' },
          { title: 'What it doesn\'t do', body: 'It doesn\'t ask any assistant about you or predict rankings. The full audit samples real answers by hand and labels them as a dated snapshot.' },
        ]} />
      </Section>

      <Section title="What we don't promise">
        <p>No one can guarantee that ChatGPT, Perplexity, Claude or Google will recommend a business: answers change daily and differ per person. What you can control is whether your site is easy to read, accurate and complete. That's what this check and the {GROWTH_AUDIT.name} help with. {BRAND}&apos;s Growth employee add-on, in development, will run these checks every week and draft the fixes for your approval.</p>
        <p><Link to="/growth-audit">See the {GROWTH_AUDIT.price} {GROWTH_AUDIT.name}</Link></p>
      </Section>
    </div>
  )
}
