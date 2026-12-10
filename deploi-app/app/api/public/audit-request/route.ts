/**
 * $149 Deploi Growth Audit requests from getdeploi.com/growth-audit (founder decision 2, 2026-11-29). Same protections
 * as /api/public/office-signup: CORS limited to the marketing site, per-IP limit (bucket `lead`), honeypot and
 * time-trap, password-like text removed, and the insert goes through the SECURITY DEFINER function
 * public_create_audit_request as the anon role (migration 068). Healthcare, legal and financial businesses are
 * refused with a polite "not available yet" (here and in the database function). Payment happens on the Stripe
 * Payment Link the site shows after this; nothing here takes money.
 */
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { env } from '@/lib/env'
import { anon } from '@/lib/db'
import { log } from '@/lib/log'
import { stripSecretsFrom } from '@/lib/leads/sanitize'
import { clientIp, hitByIp, tooManyRequests } from '@/lib/security/rate-limit'

const AUDIT_INDUSTRIES = ['retail', 'home_services', 'professional_services', 'hospitality', 'real_estate', 'other'] as const
const AUDIT_EXCLUDED = ['healthcare', 'legal', 'financial'] as const
const NOT_AVAILABLE = "Audits aren't available yet for healthcare, legal or financial businesses. We'll let you know when they are."

const Request_ = z.object({
  business: z.string().trim().min(1).max(200),
  website_url: z.string().trim().max(500).regex(/^https?:\/\/[^\s/]+\.[^\s]+/i),
  industry: z.enum([...AUDIT_INDUSTRIES, ...AUDIT_EXCLUDED]),
  email: z.string().trim().email().max(200),
  name: z.string().trim().max(120).optional().nullable(),
  message: z.string().trim().max(2000).optional().nullable(),
  /** honeypot */
  website: z.string().optional(),
  elapsed_ms: z.number().int().min(0).max(864e5).optional(),
})

function corsHeaders(origin: string | null) {
  const allowed = env.allowedOrigins
  const ok = origin && (allowed.includes(origin) || origin === env.siteUrl || (!env.isProd && /^http:\/\/localhost(:\d+)?$/.test(origin)))
  return { 'access-control-allow-origin': ok ? origin : allowed[0] ?? env.siteUrl, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'origin' }
}

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get('origin')) })
}

export async function POST(req: Request) {
  const headers = corsHeaders(req.headers.get('origin'))
  const limited = await hitByIp('lead', req)
  if (!limited.allowed) return tooManyRequests(limited, headers)
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ ok: false, error: 'invalid json' }, { status: 400, headers }) }
  const parsed = Request_.safeParse(body)
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'invalid request', issues: parsed.error.issues.map(i => i.path.join('.')) }, { status: 400, headers })
  const s = parsed.data
  if ((AUDIT_EXCLUDED as readonly string[]).includes(s.industry)) return NextResponse.json({ ok: false, error: 'not_available', message: NOT_AVAILABLE }, { status: 422, headers })
  if (s.website || (s.elapsed_ms !== undefined && s.elapsed_ms < 2500)) { log.warn('audit_request.bot_dropped', { reason: s.website ? 'honeypot' : 'too_fast' }); return NextResponse.json({ ok: true, id: null }, { headers }) }
  const { fields, removed } = stripSecretsFrom({ message: s.message })
  if (removed) log.warn('audit_request.secret_segments_removed', { count: removed })
  try {
    const id = await anon(db => db.one<{ id: string }>('select public_create_audit_request($1,$2,$3,$4,$5,$6) as id',
      [s.business, s.website_url, s.industry, s.email, s.name ?? null, fields.message]), { ip: clientIp(req.headers) })
    log.info('audit_request.created', { id: id?.id, industry: s.industry })
    return NextResponse.json({ ok: true, id: id?.id ?? null }, { headers })
  } catch (e) {
    log.error('audit_request.failed', { error: (e as Error).message })
    return NextResponse.json({ ok: false, error: 'could not save the request' }, { status: 500, headers })
  }
}
