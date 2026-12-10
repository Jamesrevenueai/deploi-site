/**
 * AEO readiness check: how ready a website is for AI assistants (ChatGPT, Perplexity, Claude, Google's AI answers)
 * to read it, understand the business and cite it. Pure functions over what was fetched (the homepage HTML as served,
 * robots.txt, llms.txt, sitemap.xml), so the browser page and the server function (api/aeo-check.ts) share one rule
 * and tests need no network.
 *
 * Honest by design: the score measures readiness (things the business controls), never rankings, mentions or
 * traffic. Every finding names what was observed and the exact fix.
 */
import { parseRobots, robotsAllows } from '../../deploi-app/lib/competitors/robots'

export type Status = 'pass' | 'warn' | 'fail' | 'info'
export type Finding = { id: string; category: CategoryKey; status: Status; title: string; detail: string; fix: string | null }
export type CategoryKey = 'access' | 'content' | 'structure' | 'entity' | 'basics'
export type Category = { key: CategoryKey; label: string; score: number; max: number }
export type AeoReport = {
  url: string
  checkedAt: string
  score: number // 0..100, readiness only
  grade: 'Strong' | 'Good' | 'Needs work' | 'Weak'
  categories: Category[]
  findings: Finding[]
}
export type AeoInput = {
  url: string
  html: string
  robots: { status: number; body: string } | null
  llms: { status: number } | null
  sitemap: { status: number; body: string } | null
  checkedAt?: Date
}

export const CATEGORY_LABELS: Record<CategoryKey, string> = {
  access: 'AI crawlers can get in',
  content: 'Readable without JavaScript',
  structure: 'Structured data and answers',
  entity: 'Who you are and how to reach you',
  basics: 'Search basics',
}

/** The crawlers that feed today's AI assistants and AI search. Names as their operators publish them. */
export const AI_CRAWLERS: { token: string; name: string; who: string }[] = [
  { token: 'gptbot', name: 'GPTBot', who: 'OpenAI (ChatGPT)' },
  { token: 'oai-searchbot', name: 'OAI-SearchBot', who: 'OpenAI (ChatGPT search)' },
  { token: 'claudebot', name: 'ClaudeBot', who: 'Anthropic (Claude)' },
  { token: 'perplexitybot', name: 'PerplexityBot', who: 'Perplexity' },
  { token: 'google-extended', name: 'Google-Extended', who: 'Google (Gemini)' },
  { token: 'googlebot', name: 'Googlebot', who: 'Google Search and AI Overviews' },
  { token: 'bingbot', name: 'Bingbot', who: 'Bing and Microsoft Copilot' },
]

const WEIGHT: Record<Status, number> = { pass: 1, warn: 0.5, fail: 0, info: 1 }

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
const attr = (tag: string, name: string) => { const m = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag); return m ? decode(m[2] ?? m[3] ?? m[4] ?? '').trim() : null }
const metaContent = (html: string, key: string, by: 'name' | 'property' = 'name') => {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) if ((attr(m[0], by) ?? '').toLowerCase() === key) return attr(m[0], 'content')
  return null
}

export function visibleText(html: string): string {
  return decode(html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<head\b[\s\S]*?<\/head>/i, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ').trim()
}

export function jsonLdTypes(html: string): string[] {
  const types = new Set<string>()
  const add = (v: unknown) => {
    if (!v || typeof v !== 'object') return
    if (Array.isArray(v)) { v.forEach(add); return }
    const o = v as Record<string, unknown>
    const t = o['@type']
    for (const x of Array.isArray(t) ? t : [t]) if (typeof x === 'string') types.add(x)
    if (o['@graph']) add(o['@graph'])
    for (const k of ['mainEntity', 'publisher', 'address', 'hasOfferCatalog', 'itemListElement']) if (o[k]) add(o[k])
  }
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { add(JSON.parse(m[1].trim())) } catch { types.add('(invalid JSON-LD)') }
  }
  return [...types]
}

function robotsFindings(robots: AeoInput['robots']): Finding[] {
  if (!robots || robots.status >= 400) return [{ id: 'robots', category: 'access', status: 'pass', title: 'No robots.txt blocks: every crawler may read the site', detail: robots ? `robots.txt answered ${robots.status}, which crawlers read as "everything allowed".` : 'No robots.txt was found, which crawlers read as "everything allowed".', fix: null }]
  if (robots.status >= 500) return [{ id: 'robots', category: 'access', status: 'warn', title: 'robots.txt returns a server error', detail: `robots.txt answered ${robots.status}. Some crawlers treat that as "do not crawl".`, fix: 'Make /robots.txt return 200 with your rules (or 404 if you have none).' }]
  const blocked: string[] = [], allowed: string[] = []
  for (const c of AI_CRAWLERS) (robotsAllows(parseRobots(robots.body, c.token), '/') ? allowed : blocked).push(`${c.name} (${c.who})`)
  if (!blocked.length) return [{ id: 'robots', category: 'access', status: 'pass', title: 'AI crawlers are allowed in', detail: `robots.txt lets ${allowed.length} of ${AI_CRAWLERS.length} major AI and search crawlers read your homepage.`, fix: null }]
  const search = blocked.filter(b => /Googlebot|Bingbot/.test(b))
  return [{
    id: 'robots', category: 'access', status: search.length ? 'fail' : 'warn',
    title: `robots.txt blocks ${blocked.length} AI or search crawler${blocked.length === 1 ? '' : 's'}`,
    detail: `Blocked from your homepage: ${blocked.join(', ')}. An assistant whose crawler is blocked can't read your pages to answer questions about you.`,
    fix: `If you want to be found in these assistants, remove the Disallow rules for them in /robots.txt, for example:\nUser-agent: ${blocked[0].split(' ')[0]}\nAllow: /`,
  }]
}

export function analyze(input: AeoInput): AeoReport {
  const { html } = input
  const findings: Finding[] = []
  const push = (f: Finding) => findings.push(f)
  let host = ''
  try { host = new URL(input.url).host } catch { /* reported by caller */ }

  // ------------------------------------------------------------ access
  findings.push(...robotsFindings(input.robots))
  const metaRobots = (metaContent(html, 'robots') ?? '').toLowerCase()
  if (/noindex|none/.test(metaRobots)) push({ id: 'meta-robots', category: 'access', status: 'fail', title: 'The homepage asks not to be indexed', detail: `<meta name="robots" content="${metaRobots}"> tells search engines and AI crawlers to leave this page out.`, fix: 'Remove "noindex" from the robots meta tag on pages you want found.' })
  else push({ id: 'meta-robots', category: 'access', status: 'pass', title: 'The homepage allows indexing', detail: 'No noindex instruction on the page.', fix: null })

  // ------------------------------------------------------------ content
  const text = visibleText(html)
  const words = text ? text.split(' ').length : 0
  if (words < 80) push({ id: 'raw-text', category: 'content', status: 'fail', title: 'The page text only appears after JavaScript runs', detail: `The HTML your server sends contains about ${words} words of visible text. Many AI crawlers read the HTML without running JavaScript, so they see an almost empty page.`, fix: 'Serve the main text in the HTML: turn on server-side rendering or prerendering for your key pages (most site builders and frameworks have a setting for it).' })
  else if (words < 250) push({ id: 'raw-text', category: 'content', status: 'warn', title: 'Only a little text in the HTML', detail: `About ${words} words of visible text in the HTML as served. Assistants answer from text; thin pages give them little to quote.`, fix: 'Add a clear paragraph on what you do, for whom, where, and what it costs or how to get a quote.' })
  else push({ id: 'raw-text', category: 'content', status: 'pass', title: 'The page text is in the HTML', detail: `About ${words} words of visible text, readable without running JavaScript.`, fix: null })
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(m => visibleText(m[1])).filter(Boolean)
  if (!h1s.length) push({ id: 'h1', category: 'content', status: 'fail', title: 'No main heading (H1) in the HTML', detail: 'Assistants use the main heading to understand what a page is about.', fix: 'Give the page one <h1> that says what you do and where, e.g. "Emergency AC repair in Dayton, OH".' })
  else if (h1s.length > 1) push({ id: 'h1', category: 'content', status: 'warn', title: `${h1s.length} main headings (H1)`, detail: `Found: ${h1s.slice(0, 3).map(h => `"${h.slice(0, 60)}"`).join(', ')}.`, fix: 'Keep one H1 per page; make the others H2.' })
  else push({ id: 'h1', category: 'content', status: 'pass', title: 'One clear main heading', detail: `"${h1s[0].slice(0, 100)}"`, fix: null })

  // ------------------------------------------------------------ structure
  const types = jsonLdTypes(html)
  const entityTypes = types.filter(t => /Organization|LocalBusiness|Store|Restaurant|Dentist|Physician|LegalService|HomeAndConstructionBusiness|ProfessionalService|Corporation|Plumber|Electrician|HVACBusiness|RoofingContractor|RealEstateAgent|AutoRepair|Product|Service/i.test(t))
  if (types.includes('(invalid JSON-LD)')) push({ id: 'jsonld', category: 'structure', status: 'fail', title: 'Structured data is broken', detail: 'A JSON-LD block on the page is not valid JSON, so assistants and search engines ignore it.', fix: 'Fix the JSON in your <script type="application/ld+json"> block (test it at validator.schema.org).' })
  else if (!types.length) push({ id: 'jsonld', category: 'structure', status: 'fail', title: 'No structured data', detail: 'No schema.org JSON-LD on the page. Structured data states plainly who you are, what you offer and how to reach you.', fix: `Add an Organization or LocalBusiness block to the page <head>, e.g.:\n<script type="application/ld+json">{"@context":"https://schema.org","@type":"LocalBusiness","name":"Your business","url":"https://${host || 'yoursite.com'}","telephone":"+1-555-555-0100","address":{"@type":"PostalAddress","addressLocality":"Your city","addressRegion":"ST"}}</script>` })
  else if (!entityTypes.length) push({ id: 'jsonld', category: 'structure', status: 'warn', title: 'Structured data, but not about your business', detail: `Found: ${types.join(', ')}. Nothing says which organization or business this is.`, fix: 'Add an Organization or LocalBusiness block with your name, URL, phone and address.' })
  else push({ id: 'jsonld', category: 'structure', status: 'pass', title: 'Structured data describes the business', detail: `Found: ${types.join(', ')}.`, fix: null })
  const questionHeadings = [...html.matchAll(/<h[2-4]\b[^>]*>([\s\S]*?)<\/h[2-4]>/gi)].map(m => visibleText(m[1])).filter(h => /\?\s*$/.test(h))
  const hasFaq = types.includes('FAQPage') || /\b(FAQ|frequently asked)/i.test(text) || questionHeadings.length >= 3
  if (types.includes('FAQPage')) push({ id: 'faq', category: 'structure', status: 'pass', title: 'Questions and answers, marked up', detail: 'FAQPage structured data found: answers assistants can quote directly.', fix: null })
  else if (hasFaq) push({ id: 'faq', category: 'structure', status: 'warn', title: 'Questions and answers on the page, not marked up', detail: `${questionHeadings.length ? `${questionHeadings.length} question headings` : 'An FAQ section'} found, but no FAQPage structured data.`, fix: 'Mark your FAQ up as FAQPage JSON-LD so each question and answer is explicit.' })
  else push({ id: 'faq', category: 'structure', status: 'fail', title: 'No questions answered on the page', detail: 'Assistants answer customer questions. A page with none of your customers\' questions on it gives them nothing to cite.', fix: 'Add 5 to 8 real customer questions with short, direct answers (price ranges, areas served, how booking works, timing), as an FAQ section.' })

  // ------------------------------------------------------------ entity
  const hasTel = /href\s*=\s*["']tel:/i.test(html) || /"telephone"\s*:/.test(html)
  const phoneText = /(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/.test(text)
  push(hasTel ? { id: 'phone', category: 'entity', status: 'pass', title: 'Phone number is machine-readable', detail: 'A tap-to-call link or a structured telephone was found.', fix: null }
    : phoneText ? { id: 'phone', category: 'entity', status: 'warn', title: 'Phone number shown as plain text only', detail: 'A phone number is on the page but not as a tel: link or structured data.', fix: 'Wrap it in a link: <a href="tel:+15555550100">(555) 555-0100</a>.' }
    : { id: 'phone', category: 'entity', status: 'info', title: 'No phone number on the homepage', detail: 'Fine if you don\'t take calls; otherwise assistants can\'t give one out.', fix: 'If customers call you, show the number on the homepage as a tel: link.' })
  const hasAddress = /"PostalAddress"|"address"\s*:/.test(html) || /\b\d{1,5}\s+[A-Z][a-z]+(\s[A-Z][a-z]+)*\s(St|Street|Ave|Avenue|Rd|Road|Blvd|Dr|Drive|Ln|Lane|Way|Ct|Court)\b/.test(text)
  push(hasAddress ? { id: 'address', category: 'entity', status: 'pass', title: 'Location or address found', detail: 'Assistants can tell where you are, which matters for "near me" questions.', fix: null }
    : { id: 'address', category: 'entity', status: 'warn', title: 'No address or service area found', detail: 'Assistants answering "who does this near me?" need to know where you operate.', fix: 'Add your address, or the towns you serve, in the page text and in your structured data.' })
  const desc = metaContent(html, 'description') ?? ''
  const og = metaContent(html, 'og:title', 'property') || metaContent(html, 'og:description', 'property')
  push(og ? { id: 'og', category: 'entity', status: 'pass', title: 'Share previews are set (Open Graph)', detail: 'Links to your site show a proper title and description.', fix: null }
    : { id: 'og', category: 'entity', status: 'warn', title: 'No Open Graph tags', detail: 'Shared links and some assistants fall back to guessing your title and description.', fix: 'Add <meta property="og:title"> and <meta property="og:description"> to each page.' })

  // ------------------------------------------------------------ basics
  const title = visibleText((/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html) ?? [])[1] ?? '')
  push(!title ? { id: 'title', category: 'basics', status: 'fail', title: 'No page title', detail: 'The <title> is empty or missing.', fix: 'Add a title like "AC Repair in Dayton, OH · Cool Air HVAC" (under 60 characters).' }
    : title.length > 60 ? { id: 'title', category: 'basics', status: 'warn', title: `Page title is ${title.length} characters`, detail: `"${title.slice(0, 120)}" gets cut off in results after about 60 characters.`, fix: 'Shorten it to under 60 characters: what you do, where, and your name.' }
    : { id: 'title', category: 'basics', status: 'pass', title: 'Page title is clear and a good length', detail: `"${title}" (${title.length} characters).`, fix: null })
  push(!desc ? { id: 'description', category: 'basics', status: 'fail', title: 'No meta description', detail: 'Search results and assistants fall back to random page text.', fix: 'Add <meta name="description" content="…"> of 120–160 characters: what you do, for whom, where.' }
    : desc.length < 50 || desc.length > 170 ? { id: 'description', category: 'basics', status: 'warn', title: `Meta description is ${desc.length} characters`, detail: `"${desc.slice(0, 170)}"`, fix: 'Aim for 120–160 characters.' }
    : { id: 'description', category: 'basics', status: 'pass', title: 'Meta description is set', detail: `${desc.length} characters.`, fix: null })
  const canonical = (() => { for (const m of html.matchAll(/<link\b[^>]*>/gi)) if ((attr(m[0], 'rel') ?? '').toLowerCase() === 'canonical') return attr(m[0], 'href'); return null })()
  if (canonical) {
    let same = false
    try { const c = new URL(canonical, input.url), u = new URL(input.url); same = c.host.replace(/^www\./, '') === u.host.replace(/^www\./, '') && c.pathname.replace(/\/$/, '') === u.pathname.replace(/\/$/, '') } catch { /* invalid */ }
    push(same ? { id: 'canonical', category: 'basics', status: 'pass', title: 'Canonical points to this page', detail: canonical, fix: null }
      : { id: 'canonical', category: 'basics', status: 'warn', title: 'Canonical points to a different address', detail: `This page says its main address is ${canonical}.`, fix: 'Make each page\'s canonical point to itself unless it really is a duplicate.' })
  } else push({ id: 'canonical', category: 'basics', status: 'info', title: 'No canonical tag', detail: 'Optional; useful when the same page is reachable at several addresses.', fix: null })
  const sm = input.sitemap
  push(sm && sm.status < 400 && /<urlset|<sitemapindex/i.test(sm.body) ? { id: 'sitemap', category: 'basics', status: 'pass', title: 'Sitemap found', detail: `/sitemap.xml lists ${(sm.body.match(/<loc>/gi) ?? []).length} addresses.`, fix: null }
    : { id: 'sitemap', category: 'basics', status: 'warn', title: 'No sitemap at /sitemap.xml', detail: 'A sitemap helps crawlers find every page.', fix: 'Publish /sitemap.xml (most site builders have a switch for it) and point to it from robots.txt.' })
  push(input.llms && input.llms.status < 400 ? { id: 'llms', category: 'access', status: 'info', title: 'llms.txt found', detail: 'An optional summary file for AI tools. No assistant is known to require it.', fix: null }
    : { id: 'llms', category: 'access', status: 'info', title: 'No llms.txt (optional)', detail: 'An emerging, optional convention. Not required by any major assistant; not counted in your score.', fix: null })

  // ------------------------------------------------------------ score
  const scored = findings.filter(f => f.status !== 'info')
  const categories: Category[] = (Object.keys(CATEGORY_LABELS) as CategoryKey[]).map(key => {
    const fs = scored.filter(f => f.category === key)
    return { key, label: CATEGORY_LABELS[key], score: fs.reduce((s, f) => s + WEIGHT[f.status], 0), max: fs.length }
  })
  const total = scored.reduce((s, f) => s + WEIGHT[f.status], 0)
  const score = scored.length ? Math.round((total / scored.length) * 100) : 0
  const grade = score >= 85 ? 'Strong' : score >= 70 ? 'Good' : score >= 50 ? 'Needs work' : 'Weak'
  const order: Record<Status, number> = { fail: 0, warn: 1, pass: 2, info: 3 }
  findings.sort((a, b) => order[a.status] - order[b.status])
  return { url: input.url, checkedAt: (input.checkedAt ?? new Date()).toISOString(), score, grade, categories, findings }
}
