import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { analyze, visibleText, jsonLdTypes } from '../lib/aeo-checks'
import Aeo, { Report, requestCheck } from '../pages/Aeo'
import handler, { originOf, allowIp } from '../../api-src/aeo-check'

const para = 'We repair and install air conditioners and furnaces across Dayton, Kettering and Beavercreek. Same-day service, upfront prices and licensed technicians. '.repeat(12)
const GOOD = `<!doctype html><html lang="en"><head><title>AC Repair in Dayton, OH · Cool Air HVAC</title>
<meta name="description" content="Same-day AC and furnace repair in Dayton, Kettering and Beavercreek. Upfront prices, licensed technicians, 7 days a week.">
<meta property="og:title" content="Cool Air HVAC"><link rel="canonical" href="https://coolair.example/">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"HVACBusiness","name":"Cool Air HVAC","telephone":"+1-937-555-0100","address":{"@type":"PostalAddress","addressLocality":"Dayton"}},{"@type":"FAQPage","mainEntity":[]}]}</script>
</head><body><h1>AC repair in Dayton, OH</h1><p>${para}</p><a href="tel:+19375550100">Call</a><h2>How much does AC repair cost?</h2><p>Most repairs are $150–$450.</p></body></html>`
const SHELL = '<!doctype html><html><head><title>Deploi — Your business has unfinished work. Deploi finds it, handles it, and shows you what got done.</title></head><body><div id="root"></div><script src="/assets/index.js"></script></body></html>'
const SITEMAP = { status: 200, body: '<urlset><url><loc>https://coolair.example/</loc></url></urlset>' }

describe('AEO readiness analysis', () => {
  it('a well-prepared page scores Strong with nothing to fix', () => {
    const r = analyze({ url: 'https://coolair.example/', html: GOOD, robots: { status: 200, body: 'User-agent: *\nAllow: /' }, llms: null, sitemap: SITEMAP, checkedAt: new Date('2026-11-29T12:00:00Z') })
    expect(r.grade).toBe('Strong')
    expect(r.score).toBeGreaterThanOrEqual(85)
    expect(r.findings.filter(f => f.status === 'fail')).toEqual([])
    expect(jsonLdTypes(GOOD)).toEqual(expect.arrayContaining(['HVACBusiness', 'FAQPage', 'PostalAddress']))
  })

  it('a JavaScript-only shell fails on readable text, heading, structured data and description, with fixes', () => {
    const r = analyze({ url: 'https://shell.example/', html: SHELL, robots: null, llms: null, sitemap: null })
    const byId = Object.fromEntries(r.findings.map(f => [f.id, f]))
    expect(byId['raw-text'].status).toBe('fail')
    expect(byId['h1'].status).toBe('fail')
    expect(byId['jsonld'].status).toBe('fail')
    expect(byId['description'].status).toBe('fail')
    expect(byId['title'].status).toBe('warn') // 98 characters
    expect(byId['jsonld'].fix).toMatch(/LocalBusiness/)
    expect(r.score).toBeLessThan(50)
    expect(visibleText(SHELL)).toBe('')
  })

  it('robots.txt: blocking AI crawlers is a warning, blocking search crawlers a failure; llms.txt never counts', () => {
    const ai = analyze({ url: 'https://x.example/', html: GOOD, robots: { status: 200, body: 'User-agent: GPTBot\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /' }, llms: null, sitemap: SITEMAP })
    expect(ai.findings.find(f => f.id === 'robots')).toMatchObject({ status: 'warn', detail: expect.stringMatching(/GPTBot.*ClaudeBot/) })
    const all = analyze({ url: 'https://x.example/', html: GOOD, robots: { status: 200, body: 'User-agent: *\nDisallow: /' }, llms: { status: 200 }, sitemap: SITEMAP })
    expect(all.findings.find(f => f.id === 'robots')!.status).toBe('fail')
    expect(all.findings.find(f => f.id === 'llms')!.status).toBe('info')
    const noRobots = analyze({ url: 'https://x.example/', html: GOOD, robots: { status: 404, body: '' }, llms: null, sitemap: SITEMAP })
    expect(noRobots.findings.find(f => f.id === 'robots')!.status).toBe('pass')
  })

  it('broken JSON-LD, noindex and a canonical pointing elsewhere are reported', () => {
    const html = GOOD.replace('"@context"', '@context').replace('<link rel="canonical" href="https://coolair.example/">', '<link rel="canonical" href="https://other.example/page"><meta name="robots" content="noindex">')
    const r = analyze({ url: 'https://coolair.example/', html, robots: null, llms: null, sitemap: null })
    expect(r.findings.find(f => f.id === 'jsonld')!.status).toBe('fail')
    expect(r.findings.find(f => f.id === 'meta-robots')!.status).toBe('fail')
    expect(r.findings.find(f => f.id === 'canonical')!.status).toBe('warn')
  })
})

describe('/api/aeo-check', () => {
  const fakeRes = () => { const r = { statusCode: 0, headers: {} as Record<string, string>, body: '', setHeader(k: string, v: string) { this.headers[k] = v }, end(b: string) { this.body = b } }; return r }
  const call = async (method: string, body: unknown, ip = '203.0.113.' + Math.floor(Math.random() * 250)) => { const res = fakeRes(); await handler({ method, body, headers: { 'x-forwarded-for': ip } } as never, res as never); return { status: res.statusCode, json: JSON.parse(res.body) } }

  it('normalizes addresses to an https origin and refuses junk', () => {
    expect(originOf('coolair.example')).toBe('https://coolair.example')
    expect(originOf('http://WWW.Coolair.example/services?x=1')).toBe('https://www.coolair.example')
    expect(originOf('localhost')).toBeNull()
    expect(originOf('https://user:pw@coolair.example')).toBeNull()
    expect(originOf(42)).toBeNull()
  })

  it('only POST; a missing address is a 400; private and loopback addresses are refused without being fetched', async () => {
    expect((await call('GET', {})).status).toBe(405)
    expect((await call('POST', {})).status).toBe(400)
    for (const u of ['127.0.0.1', '10.0.0.5', '192.168.1.1', '169.254.169.254']) {
      const r = await call('POST', { url: u })
      expect([u, r.status]).toEqual([u, 422])
      expect(r.json.error).toMatch(/couldn't check that site/)
    }
  })

  it('limits checks per connection', () => {
    const ip = '198.51.100.77', now = Date.now()
    for (let i = 0; i < 8; i++) expect(allowIp(ip, now + i)).toBe(true)
    expect(allowIp(ip, now + 9)).toBe(false)
    expect(allowIp(ip, now + 11 * 60 * 1000)).toBe(true)
  })
})

describe('/aeo page', () => {
  it('explains AEO in plain words, offers the free check, and makes no promises', () => {
    const { container } = render(<MemoryRouter><Aeo /></MemoryRouter>)
    const text = container.textContent ?? ''
    expect(screen.getByRole('form', { name: 'AEO check' })).toBeTruthy()
    expect(text).toMatch(/What is AEO\?/)
    expect(text).toMatch(/GPTBot/)
    expect(text).toMatch(/No one can guarantee/) // the only use of the word: saying we don't
    expect(text.replace('No one can guarantee', '')).not.toMatch(/guarantee|testimonial|trusted by|#1|rank you/i)
  })

  it('the report shows the score, every finding with its fix, the readiness disclaimer and the $149 audit', () => {
    const report = analyze({ url: 'https://shell.example/', html: SHELL, robots: null, llms: null, sitemap: null, checkedAt: new Date('2026-11-29T12:00:00Z') })
    const { container } = render(<MemoryRouter><Report report={report} /></MemoryRouter>)
    expect(screen.getByTestId('aeo-score').textContent).toContain(String(report.score))
    expect(container.querySelectorAll('[data-status="fail"]').length).toBeGreaterThanOrEqual(4)
    expect(container.textContent).toMatch(/not a ranking/)
    expect(screen.getByRole('link', { name: 'Get the full $149 audit' })).toHaveAttribute('href', '/growth-audit')
  })

  it('the page client passes errors through and never throws', async () => {
    const ok = await requestCheck('x.example', (async () => new Response(JSON.stringify({ ok: true, report: { score: 1 } }))) as typeof fetch)
    expect(ok.ok).toBe(true)
    const bad = await requestCheck('x.example', (async () => new Response(JSON.stringify({ ok: false, error: 'nope' }), { status: 422 })) as typeof fetch)
    expect(bad).toEqual({ ok: false, error: 'nope' })
    const down = await requestCheck('x.example', (async () => { throw new Error('offline') }) as typeof fetch)
    expect(down.ok).toBe(false)
  })
})

