if (process.env.WEB_TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.WEB_TEST_DATABASE_URL
/**
 * POST /api/public/audit-request: the $149 Growth Audit request from getdeploi.com/growth-audit.
 * Stores a tagged prospect through the SECURITY DEFINER function; refuses healthcare, legal and financial politely
 * (in the route and in the database function); drops bots without storing them.
 */
import { describe, it, expect, afterAll } from 'vitest'
import { prepareDb } from '../db/helpers'
import { admin, anon } from '../../lib/db'

const ready = await prepareDb()
const post = async (body: unknown, origin = 'https://getdeploi.com') => {
  const { POST } = await import('../../app/api/public/audit-request/route')
  const ip = `198.51.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`
  const r = await POST(new Request('http://localhost/api/public/audit-request', { method: 'POST', headers: { 'content-type': 'application/json', origin, 'x-forwarded-for': ip }, body: JSON.stringify(body) }))
  return { status: r.status, json: await r.json() as { ok: boolean; id?: string | null; error?: string; message?: string } }
}
const EMAIL = 'owner@lakeside-bikes.example'
const body = { business: 'Lakeside Bikes', website_url: 'https://lakeside-bikes.example', industry: 'retail', email: EMAIL, name: 'Sam', message: 'We want more walk-ins', website: '', elapsed_ms: 9000 }

describe.skipIf(!ready)('POST /api/public/audit-request', () => {
  afterAll(async () => { await admin(db => db.query('delete from prospects where lower(email) = $1', [EMAIL])) })

  it('creates a prospect tagged for the audit, with the website and industry; a repeat dedupes', async () => {
    const r = await post(body)
    expect(r.status).toBe(200)
    const p = await admin(db => db.one<{ agency_name: string; service_interest: string; tags: string[]; website_url: string; website_details: Record<string, unknown> }>('select agency_name, service_interest, tags, website_url, website_details from prospects where id = $1', [r.json.id]))
    expect(p).toMatchObject({ agency_name: 'Lakeside Bikes', service_interest: 'growth_audit', website_url: 'https://lakeside-bikes.example', website_details: { industry: 'retail' } })
    expect(p!.tags).toEqual(expect.arrayContaining(['Growth audit', 'Retail']))
    const t = await admin(db => db.one<{ subject: string; body: string }>(`select subject, body from touches where prospect_id = $1 limit 1`, [r.json.id]))
    expect(t).toMatchObject({ subject: 'Growth audit request', body: 'We want more walk-ins' })
    expect((await post(body)).json.id).toBe(r.json.id)
  })

  it('healthcare, legal and financial get a polite "not available yet"; the database refuses them too', async () => {
    for (const industry of ['healthcare', 'legal', 'financial']) {
      const r = await post({ ...body, email: `x.${industry}@clinic.example`, industry })
      expect(r.status, industry).toBe(422)
      expect(r.json).toMatchObject({ ok: false, error: 'not_available', message: expect.stringMatching(/aren't available yet for healthcare, legal or financial/) })
    }
    await expect(anon(db => db.one(`select public_create_audit_request('Clinic', 'https://clinic.example', 'healthcare', 'a@clinic.example', null, null)`))).rejects.toThrow(/industry not available/)
    expect(await admin(db => db.one(`select 1 from prospects where email like 'x.%@clinic.example'`))).toBeNull()
  })

  it('refuses a missing website or an unknown industry; a bot is answered but not stored', async () => {
    expect((await post({ ...body, website_url: 'lakeside' })).status).toBe(400)
    expect((await post({ ...body, industry: 'casino' })).status).toBe(400)
    await admin(db => db.query('delete from prospects where lower(email) = $1', [EMAIL]))
    expect((await post({ ...body, website: 'http://spam.example' })).json).toEqual({ ok: true, id: null })
    expect((await post({ ...body, elapsed_ms: 300 })).json).toEqual({ ok: true, id: null })
    expect(await admin(db => db.one('select 1 from prospects where lower(email) = $1', [EMAIL]))).toBeNull()
  })
})
