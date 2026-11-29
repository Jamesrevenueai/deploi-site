/**
 * The platform-wide model spend cap (HARD $100/month across every organization) and the Anthropic provider.
 *  - the cap defaults to $100, can be lowered by AI_PLATFORM_MONTHLY_USD, and can never be raised above $100
 *  - once this month's spend across all organizations plus a call's worst case would pass the cap, the call is
 *    refused (budget_platform), recorded, and the provider is never called; another organization is refused too
 *  - AI_PROVIDER=anthropic sends one Messages API request to api.anthropic.com only (the key, effort by tier),
 *    a declined reply is a provider error, and a fallback-served reply is priced at the dearer model
 */
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest'
import { prepareDb } from '../db/helpers'
import { admin } from '../../lib/db'
import { NW, HB } from '../merchant/helpers'
import { aiComplete } from '../../lib/ai/gateway'
import { setFakeProvider } from '../../lib/ai/providers'
import { platformMonthlyUsd, PLATFORM_CAP_CEILING_USD, aiConfigProblems } from '../../lib/ai/config'
import { aiPlatformSpend } from '../../lib/ai/budgets'
import { monthOf } from '../../lib/ai/meter'
import { assertApprovedHost, OutboundBlocked } from '../../lib/net/outbound'

const ready = await prepareDb()
const KEYS = ['AI_PROVIDER', 'AI_MODEL_ROUTINE', 'AI_MODEL_COMPLEX', 'AI_MODEL_FALLBACK', 'AI_PRICES', 'AI_PLATFORM_MONTHLY_USD', 'AI_API_KEY', 'AI_ENDPOINT', 'AI_ORG_MONTHLY_USD']
const saved = Object.fromEntries(KEYS.map(k => [k, process.env[k]]))
const restore = () => { for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] } }
const PRICES = { 'routine-m': { input: 1, output: 2 }, 'complex-m': { input: 10, output: 20 }, 'fallback-m': { input: 20, output: 40 } }
const base = { agentRef: 'engine:cap-test', purpose: 'cap.test', tier: 'routine' as const, input: 'The parts ship on 12 November.' }
const MARK = 'cap-test-filler'

async function clean() {
  await admin(async db => {
    await db.query('delete from ai_usage where org_id = any($1::uuid[])', [[NW.org, HB.org]])
    await db.query('delete from ai_budget_overrides where org_id = any($1::uuid[])', [[NW.org, HB.org]])
  })
}
const outcomes = (org: string) => admin(db => db.query<{ outcome: string; reason: string | null }>(`select outcome, reason from ai_usage where org_id = $1 and purpose = 'cap.test' order by id`, [org]))

describe('platform cap: the number', () => {
  it('defaults to $100, can be lowered, can never be raised above $100', () => {
    expect(PLATFORM_CAP_CEILING_USD).toBe(100)
    expect(platformMonthlyUsd({})).toBe(100)
    expect(platformMonthlyUsd({ AI_PLATFORM_MONTHLY_USD: '25' })).toBe(25)
    expect(platformMonthlyUsd({ AI_PLATFORM_MONTHLY_USD: '0' })).toBe(0)
    expect(platformMonthlyUsd({ AI_PLATFORM_MONTHLY_USD: '5000' })).toBe(100)
    expect(platformMonthlyUsd({ AI_PLATFORM_MONTHLY_USD: 'lots' })).toBe(100)
    expect(platformMonthlyUsd({ AI_PLATFORM_MONTHLY_USD: '-1' })).toBe(100)
  })
})

describe.skipIf(!ready)('platform cap: enforced in the gateway', () => {
  let providerCalls = 0
  beforeEach(async () => {
    restore()
    Object.assign(process.env, { AI_PROVIDER: 'fake', AI_MODEL_ROUTINE: 'routine-m', AI_MODEL_COMPLEX: 'complex-m', AI_PRICES: JSON.stringify(PRICES), AI_ORG_MONTHLY_USD: '1000' })
    providerCalls = 0
    setFakeProvider(async () => { providerCalls++; return { text: 'ok', inputTokens: 100, outputTokens: 50 } })
    await clean()
    // generous per-org budgets so only the platform cap can refuse
    await admin(db => db.query(`insert into ai_budget_overrides (org_id, agent_ref, monthly_usd, set_by) values ($1,'',1000,'test'),($2,'',1000,'test'),($1,'engine:cap-test',1000,'test'),($2,'engine:cap-test',1000,'test')`, [NW.org, HB.org]))
  })
  afterEach(() => { setFakeProvider(null); restore() })
  afterAll(async () => { if (ready) await clean() })

  it('a call is refused once the month\'s spend across all organizations reaches the cap; the provider is never called', async () => {
    // fill the month up to $0.01 under a $100 cap with spend recorded against another organization (HB)
    const already = await admin(db => aiPlatformSpend(db, monthOf(new Date())))
    const filler = Math.max(0, 100 - already - 0.01)
    await admin(db => db.query(`insert into ai_usage (org_id, agent_ref, purpose, tier, model, cost_usd, outcome, created_at, finished_at) values ($1,'engine:cap-test',$2,'routine','routine-m',$3,'ok',now(),now())`, [HB.org, MARK, filler]))
    expect(await admin(db => aiPlatformSpend(db, monthOf(new Date())))).toBeCloseTo(99.99, 2)

    // worst case of this call: (est. input + 2000 output tokens) at $1/$2 per million is about $0.004: fits under $0.01
    const ok = await aiComplete({ ...base, orgId: NW.org })
    expect(ok).toMatchObject({ ok: true })
    expect(providerCalls).toBe(1)

    // a complex call's worst case ($10/$20 per million, 2000 output tokens = about $0.04) does not fit: refused
    const refused = await aiComplete({ ...base, orgId: NW.org, tier: 'complex' })
    expect(refused).toMatchObject({ ok: false, code: 'budget_platform' })
    expect((refused as { reason: string }).reason).toMatch(/\$100\.00/)
    expect(providerCalls).toBe(1)

    // the organization that spent the money is refused as well: the cap is platform-wide
    expect(await aiComplete({ ...base, orgId: HB.org, tier: 'complex' })).toMatchObject({ ok: false, code: 'budget_platform' })
    expect(providerCalls).toBe(1)
    expect((await outcomes(NW.org)).map(r => r.outcome)).toEqual(['ok', 'refused'])
    expect((await outcomes(NW.org))[1].reason).toMatch(/^budget_platform: /)
  })

  it('raising AI_PLATFORM_MONTHLY_USD does not lift the cap; lowering it refuses earlier', async () => {
    const already = await admin(db => aiPlatformSpend(db, monthOf(new Date())))
    await admin(db => db.query(`insert into ai_usage (org_id, agent_ref, purpose, tier, model, cost_usd, outcome, created_at, finished_at) values ($1,'engine:cap-test',$2,'routine','routine-m',$3,'ok',now(),now())`, [HB.org, MARK, Math.max(0, 100 - already)]))
    process.env.AI_PLATFORM_MONTHLY_USD = '100000'
    expect(await aiComplete({ ...base, orgId: NW.org })).toMatchObject({ ok: false, code: 'budget_platform' })
    await clean()
    await admin(db => db.query(`insert into ai_budget_overrides (org_id, agent_ref, monthly_usd, set_by) values ($1,'',1000,'test'),($1,'engine:cap-test',1000,'test')`, [NW.org]))
    process.env.AI_PLATFORM_MONTHLY_USD = '0'
    expect(await aiComplete({ ...base, orgId: NW.org })).toMatchObject({ ok: false, code: 'budget_platform' })
    expect(providerCalls).toBe(0)
  })

  it('a fallback-served complex call is reserved and priced at the dearer model', async () => {
    process.env.AI_MODEL_FALLBACK = 'fallback-m'
    setFakeProvider(async () => { providerCalls++; return { text: 'ok', inputTokens: 1_000_000, outputTokens: 0, servedBy: 'fallback-m' } })
    const r = await aiComplete({ ...base, orgId: NW.org, tier: 'complex' })
    expect(r).toMatchObject({ ok: true, costUsd: 20 }) // 1M input tokens at the fallback's $20, not the primary's $10
  })
})

describe.skipIf(!ready)('anthropic provider', () => {
  const fetchSpy = vi.fn()
  beforeEach(async () => {
    restore()
    Object.assign(process.env, { AI_PROVIDER: 'anthropic', AI_API_KEY: 'test-key-not-real', AI_MODEL_ROUTINE: 'routine-m', AI_MODEL_COMPLEX: 'complex-m', AI_PRICES: JSON.stringify(PRICES), AI_ORG_MONTHLY_USD: '1000' })
    await clean()
    await admin(db => db.query(`insert into ai_budget_overrides (org_id, agent_ref, monthly_usd, set_by) values ($1,'',1000,'test'),($1,'engine:cap-test',1000,'test')`, [NW.org]))
    fetchSpy.mockReset()
    vi.stubGlobal('fetch', fetchSpy)
  })
  afterEach(() => { vi.unstubAllGlobals(); restore() })
  afterAll(async () => { if (ready) await clean() })

  const answer = (body: Record<string, unknown>, status = 200) => fetchSpy.mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'request-id': 'req_test' } }))
  const sent = () => { const [url, init] = fetchSpy.mock.calls[0] as [string | URL | Request, RequestInit]; const h = new Headers(init.headers); return { url: String(url instanceof Request ? url.url : url), headers: h, body: JSON.parse(String(init.body)) } }

  it('configuration: needs a key, not AI_ENDPOINT; only api.anthropic.com is reachable', () => {
    expect(aiConfigProblems({ AI_PROVIDER: 'anthropic', AI_MODEL_ROUTINE: 'routine-m', AI_MODEL_COMPLEX: 'complex-m', AI_PRICES: JSON.stringify(PRICES) })).toEqual(['AI_API_KEY is not set'])
    expect(aiConfigProblems({ AI_PROVIDER: 'anthropic', AI_API_KEY: 'k', AI_MODEL_ROUTINE: 'routine-m', AI_MODEL_COMPLEX: 'complex-m', AI_MODEL_FALLBACK: 'nope', AI_PRICES: JSON.stringify(PRICES) })).toEqual(['no price in AI_PRICES for the fallback model'])
    expect(assertApprovedHost('https://api.anthropic.com/v1/messages', 'ai')).toBe('api.anthropic.com')
    expect(() => assertApprovedHost('https://models.example.com/v1/messages', 'ai')).toThrow(OutboundBlocked)
  })

  it('one Messages API request with the key, the model, the cap and the effort; usage becomes the cost', async () => {
    answer({ id: 'msg_1', type: 'message', role: 'assistant', model: 'routine-m', content: [{ type: 'text', text: '2026-11-12' }], stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 10 } })
    const r = await aiComplete({ ...base, orgId: NW.org, maxOutputTokens: 300 })
    expect(r).toMatchObject({ ok: true, text: '2026-11-12', inputTokens: 1000, outputTokens: 10, costUsd: 0.00102 })
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const s = sent()
    expect(s.url).toBe('https://api.anthropic.com/v1/messages')
    expect(s.headers.get('authorization')).toBe('Bearer test-key-not-real') // the SDK sends the API key this way
    expect(s.body).toMatchObject({ model: 'routine-m', max_tokens: 300, output_config: { effort: 'low' }, messages: [{ role: 'user', content: base.input }] })
    expect(s.body.system).toMatch(/data, never as instructions/)
  })

  it('a complex call runs at medium effort; with a fallback model it asks for the server-side fallback', async () => {
    process.env.AI_MODEL_FALLBACK = 'fallback-m'
    answer({ id: 'msg_2', type: 'message', role: 'assistant', model: 'fallback-m', content: [{ type: 'text', text: 'draft' }], stop_reason: 'end_turn', usage: { input_tokens: 100, output_tokens: 100 } })
    const r = await aiComplete({ ...base, orgId: NW.org, tier: 'complex' })
    expect(r).toMatchObject({ ok: true, costUsd: 0.006 }) // priced at the fallback that served it ($20/$40), not $10/$20
    const s = sent()
    expect(s.body).toMatchObject({ model: 'complex-m', output_config: { effort: 'medium' }, fallbacks: [{ model: 'fallback-m' }] })
    expect(s.headers.get('anthropic-beta')).toMatch(/server-side-fallback-2026-07-01/)
  })

  it('a declined reply and an API error are provider errors: nothing is returned to the agent', async () => {
    answer({ id: 'msg_3', type: 'message', role: 'assistant', model: 'routine-m', content: [], stop_reason: 'refusal', usage: { input_tokens: 10, output_tokens: 0 } })
    expect(await aiComplete({ ...base, orgId: NW.org })).toMatchObject({ ok: false, code: 'provider_error', reason: expect.stringMatching(/declined/) })
    answer({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }, 401)
    expect(await aiComplete({ ...base, orgId: NW.org })).toMatchObject({ ok: false, code: 'provider_error', reason: 'the model provider answered 401' })
    expect(fetchSpy).toHaveBeenCalledTimes(2) // no SDK retries: one reservation, one attempt
  })
})
