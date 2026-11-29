/**
 * POST /api/aeo-check { url } → AeoReport (src/lib/aeo-checks.ts).
 *
 * A Vercel Function of the marketing site. It reads only the PUBLIC homepage, robots.txt, llms.txt and sitemap.xml
 * of the address given, through the same SSRF-safe fetcher the app uses (deploi-app/lib/net/safe-fetch.ts: https
 * only, DNS resolved and private / reserved addresses refused, redirects kept on the same site, size and time caps).
 * Nothing is stored. Abuse limits: per-IP requests in a sliding window and a short per-site cache, both in this
 * function instance's memory (best effort; Vercel's firewall is the outer limit).
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { safeFetch, FetchRefused } from '../deploi-app/lib/net/safe-fetch'
import { analyze, type AeoReport } from '../src/lib/aeo-checks'

export const config = { maxDuration: 30 }

const WINDOW_MS = 10 * 60 * 1000
const PER_IP = 8
const CACHE_MS = 10 * 60 * 1000
const hits = new Map<string, number[]>()
const cache = new Map<string, { at: number; report: AeoReport }>()

export function allowIp(ip: string, now = Date.now()): boolean {
  const recent = (hits.get(ip) ?? []).filter(t => now - t < WINDOW_MS)
  if (recent.length >= PER_IP) { hits.set(ip, recent); return false }
  recent.push(now); hits.set(ip, recent)
  if (hits.size > 5000) hits.clear()
  return true
}

/** "example.com", "https://www.example.com/page" → https origin, or null. */
export function originOf(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const raw = input.trim()
  if (!raw || raw.length > 300) return null
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
    if (!u.hostname.includes('.') || u.username || u.password) return null
    return `https://${u.host.toLowerCase()}`
  } catch { return null }
}

async function readBody(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') return req.body as Record<string, unknown>
  if (typeof req.body === 'string') { try { return JSON.parse(req.body) } catch { return {} } }
  const chunks: Buffer[] = []
  let size = 0
  for await (const c of req) { size += (c as Buffer).length; if (size > 4096) break; chunks.push(c as Buffer) }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') } catch { return {} }
}

const send = (res: ServerResponse, status: number, body: unknown) => {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

const side = async (url: string, maxBytes: number) => {
  try { const r = await safeFetch(url, { maxBytes, timeoutMs: 6000, maxRedirects: 2 }); return { status: r.status, body: r.body } } catch { return null }
}

export async function runCheck(origin: string): Promise<AeoReport> {
  const home = await safeFetch(origin, { maxBytes: 3 * 1024 * 1024, timeoutMs: 10000, maxRedirects: 3, accept: /text\/html|application\/xhtml/ })
  if (home.status >= 400) throw new FetchRefused('network', `the homepage answered ${home.status}`)
  const [robots, llms, sitemap] = await Promise.all([side(`${origin}/robots.txt`, 256 * 1024), side(`${origin}/llms.txt`, 64 * 1024), side(`${origin}/sitemap.xml`, 1024 * 1024)])
  return analyze({ url: home.url, html: home.body, robots, llms: llms ? { status: llms.status } : null, sitemap })
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  if (req.method !== 'POST') { res.setHeader('allow', 'POST'); return send(res, 405, { ok: false, error: 'Use POST.' }) }
  const ip = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || String(req.headers['x-real-ip'] ?? 'unknown')
  if (!allowIp(ip)) return send(res, 429, { ok: false, error: 'Too many checks from your connection. Please try again in a few minutes.' })
  const origin = originOf((await readBody(req)).url)
  if (!origin) return send(res, 400, { ok: false, error: 'Please enter a website address, for example example.com.' })
  const hit = cache.get(origin)
  if (hit && Date.now() - hit.at < CACHE_MS) return send(res, 200, { ok: true, report: hit.report, cached: true })
  try {
    const report = await runCheck(origin)
    cache.set(origin, { at: Date.now(), report })
    if (cache.size > 1000) cache.clear()
    return send(res, 200, { ok: true, report })
  } catch (e) {
    const reason = e instanceof FetchRefused ? e.message : 'the site could not be reached'
    return send(res, 422, { ok: false, error: `We couldn't check that site: ${reason}. Make sure the address is right and the site is public (https).` })
  }
}
