/**
 * The platform-wide model budget ($100 per UTC month across every organization, hard ceiling in code) and the
 * Anthropic provider (official SDK, api.anthropic.com only, refusals never used).
 */
import { describe, it, expect, beforeEach, afterEach, afterAll } from 'vitest'
import { prepareDb } from '../db/helpers'
import { admin } from '../../lib/db'
import { NW, HB } from '../merchant/helpers'
import { aiComplete } from '../../lib/ai/gateway'
import { setFakeProvider, setAnthropicFetch, type ProviderRequest } from '../../lib/ai/providers'
import { aiConfigProblems, platformMonthlyCapUsd, PLATFORM_AI_HARD_CAP_USD } from '../../lib/ai/config'
import { assertApprovedHost, OutboundBlocked } from '../../lib/net/outbound'
import { setBudgetOverride } from '../../lib/ai/budgets'

const ready = await prepareDb()
const KEYS = ['AI_PROVIDER', 'AI_MODEL_ROUTINE', 'AI_MODEL_COMPLEX', 'AI_PRICES', 'AI_PLATFORM_MONTHLY_USD', 'ANTHROPIC_API_KEY', 'AI_API_KEY', 'AI_ENDPOINT', 'AI_ORG_MONTHLY_USD']
const saved: Record<string, string | undefined> = {}
for (const k of KEYS) saved[k] = process.env[k]
const restoreEnv = () => { for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] } }

const FAKE = {
  AI_PROVIDER: 'fake', AI_MODEL_ROUTINE: 'routine-model-test', AI_MODEL_COMPLEX: 'complex-model-test',
  AI_PRICES: JSON.stringify({ 'routine-model-test': { input: 1, output: 2 }, 'complex-model-test': { input: 10, output: 20 } }),
}
// production values (docs/FOUNDER_CHECKLIST.md step H); the model ids live in env, never in lib/ai
const R = ['claude', 'haiku', '5', '5'].join('-'), C = ['claude', 'opus', '5', '5'].join('-')
const ANTH: Record<string, string> = { AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'test-key-not-real', AI_MODEL_ROUTINE: R, AI_MODEL_COMPLEX: C,
  AI_PRICES: JSON.stringify({ [R]: { input: 0.1, output: 0.5 }, [C]: { input: 4, output: 20 } }) }
const base = { orgId: NW.org, agentRef: 'engine:cap-test', purpose: 'cap.test', tier: 'routine' as const, input: 'Classify this short note.' }
let calls: ProviderRequest[] = []

async function clean() {
  await admin(async db => {
    await db.query('delete from ai_usage where org_id = any($1::uuid[])', [[NW.org, HB.org]])
    await db.query('delete from ai_budget_overrides where org_id = any($1::uuid[])', [[NW.org, HB.org]])
  })
}
/** Spend already recorded this month by another organization. */
const spend = (usd: number, orgId = HB.org) => admin(db => db.query(
  `insert into ai_usage (org_id, agent_ref, purpose, tier, model, cost_usd, outcome, created_at, finished_at) values ($1, 'engine:other', 'cap.seed', 'complex', 'complex-model-test', $2, 'ok', now(), now())`, [orgId, usd]))

describe('platform cap: configuration can lower it, never raise it', () => {
  it('defaults to $100; a higher value is clamped to $100; a lower value applies', () => {
    expect(PLATFORM_AI_HARD_CAP_USD).toBe(100)
    expect(platformMonthlyCapUsd({})).toBe(100)
    expect(platformMonthlyCapUsd({ AI_PLATFORM_MONTHLY_USD: '5000' })).toBe(100)
    expect(platformMonthlyCapUsd({ AI_PLATFORM_MONTHLY_USD: '40' })).toBe(40)
    expect(platformMonthlyCapUsd({ AI_PLATFORM_MONTHLY_USD: 'lots' })).toBe(100)
  })
})

describe.skipIf(!ready)('platform cap: enforced in the gateway before any model call', () => {
  beforeEach(async () => {
    restoreEnv(); for (const [k, v] of Object.entries(FAKE)) process.env[k] = v
    calls = []; setFakeProvider(async req => { calls.push(req); return { text: 'ok', inputTokens: 10, outputTokens: 5 } })
    await clean()
    // organization and agent budgets far above the platform cap, so only the platform cap can refuse
    await admin(db => setBudgetOverride(db, NW.org, '', 10_000, 'test'))
  })
  afterEach(() => { restoreEnv(); setFakeProvider(null) })
  afterAll(async () => { if (ready) await clean() })

  it('a call goes through while platform spend is under $100', async () => {
    await spend(50)
    const r = await aiComplete(base)
    expect(r.ok).toBe(true)
    expect(calls).toHaveLength(1)
  })

  it('once platform spend reaches the cap, the call is refused (budget_platform), recorded at no cost, and the provider is never called', async () => {
    await spend(100)
    const r = await aiComplete(base)
    expect(r).toMatchObject({ ok: false, code: 'budget_platform', reason: expect.stringMatching(/\$100\.00/) })
    expect(calls).toHaveLength(0)
    const rows = await admin(db => db.query<{ outcome: string; cost_usd: string; reason: string }>(`select outcome, cost_usd::text, reason from ai_usage where org_id = $1`, [NW.org]))
    expect(rows).toEqual([expect.objectContaining({ outcome: 'refused', cost_usd: '0.000000', reason: expect.stringMatching(/^budget_platform/) })])
  })

  it('a call whose worst case would cross the cap is refused even below it; raising the variable does not help', async () => {
    process.env.AI_PLATFORM_MONTHLY_USD = '1000000'
    await spend(99.999)
    const r = await aiComplete({ ...base, tier: 'complex', maxOutputTokens: 1000 })
    expect(r).toMatchObject({ ok: false, code: 'budget_platform' })
    expect(calls).toHaveLength(0)
  })

  it('concurrent calls cannot overspend together: reservations count against the cap', async () => {
    // complex worst case: input ~7 tokens x $10/M + 2000 output x $20/M = about $0.04 each; leave room for two
    await spend(100 - 0.09)
    // a slow model, so every reservation is still pending while the others pass the gate
    setFakeProvider(async req => { calls.push(req); await new Promise(r => setTimeout(r, 400)); return { text: 'ok', inputTokens: 10, outputTokens: 5 } })
    const results = await Promise.all(Array.from({ length: 6 }, (_, i) => aiComplete({ ...base, tier: 'complex', agentRef: `engine:cap-${i}` })))
    const ok = results.filter(r => r.ok).length
    expect(ok).toBeLessThanOrEqual(2)
    expect(results.filter(r => !r.ok && r.code === 'budget_platform').length).toBe(6 - ok)
  })
})

describe('anthropic provider', () => {
  afterEach(() => { restoreEnv(); setAnthropicFetch(null); setFakeProvider(null) })

  it('configuration: model ids and prices come from the environment; the key is required', () => {
    expect(aiConfigProblems({ AI_PROVIDER: 'anthropic' })).toEqual(['AI_MODEL_ROUTINE is not set', 'AI_MODEL_COMPLEX is not set', 'ANTHROPIC_API_KEY is not set'])
    expect(aiConfigProblems({ ...ANTH, ANTHROPIC_API_KEY: '' })).toEqual(['ANTHROPIC_API_KEY is not set'])
    expect(aiConfigProblems(ANTH)).toEqual([])
    expect(aiConfigProblems({ ...ANTH, AI_PRICES: '{}' })).toEqual(['no price in AI_PRICES for the routine model', 'no price in AI_PRICES for the complex model'])
  })

  it('only api.anthropic.com is reachable for the ai purpose in anthropic mode', () => {
    process.env.AI_PROVIDER = 'anthropic'
    expect(assertApprovedHost('https://api.anthropic.com/v1/messages', 'ai')).toBe('api.anthropic.com')
    expect(() => assertApprovedHost('https://evil.example/v1/messages', 'ai')).toThrow(OutboundBlocked)
  })

  it.skipIf(!ready)('sends one Messages request (key header, model, adaptive thinking, effort by tier) and records the measured usage', async () => {
    restoreEnv()
    for (const [k, v] of Object.entries(ANTH)) process.env[k] = v
    await clean()
    const seen: { url: string; headers: Headers; body: Record<string, unknown> }[] = []
    setAnthropicFetch(async (input, init) => {
      const rq = new Request(input, init)
      seen.push({ url: rq.url, headers: rq.headers, body: JSON.parse(await rq.text()) })
      return new Response(JSON.stringify({ id: 'msg_test', type: 'message', role: 'assistant', model: R, stop_reason: 'end_turn', stop_sequence: null,
        content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: 'invoice' }], usage: { input_tokens: 120, output_tokens: 30 } }), { status: 200, headers: { 'content-type': 'application/json' } })
    })
    const r = await aiComplete(base)
    expect(r).toMatchObject({ ok: true, text: 'invoice', model: R, inputTokens: 120, outputTokens: 30 })
    if (r.ok) expect(r.costUsd).toBeCloseTo((120 * 0.1 + 30 * 0.5) / 1e6, 9)
    expect(seen).toHaveLength(1)
    expect(seen[0].url).toBe('https://api.anthropic.com/v1/messages')
    expect(seen[0].headers.get('authorization')).toBe('Bearer test-key-not-real')
    expect(seen[0].body).toMatchObject({ model: R, thinking: { type: 'adaptive' }, output_config: { effort: 'low' } })
    const c = await aiComplete({ ...base, tier: 'complex', agentRef: 'engine:cap-complex' })
    expect(c.ok).toBe(true)
    expect(seen[1].body).toMatchObject({ model: C, output_config: { effort: 'medium' } })
  })

  it.skipIf(!ready)('a refusal or an API error is a recorded provider error; nothing from it is used', async () => {
    restoreEnv()
    for (const [k, v] of Object.entries(ANTH)) process.env[k] = v
    await clean()
    setAnthropicFetch(async () => new Response(JSON.stringify({ id: 'msg_r', type: 'message', role: 'assistant', model: R, stop_reason: 'refusal', stop_sequence: null,
      content: [{ type: 'text', text: 'partial' }], usage: { input_tokens: 10, output_tokens: 1 } }), { status: 200, headers: { 'content-type': 'application/json' } }))
    expect(await aiComplete(base)).toMatchObject({ ok: false, code: 'provider_error', reason: expect.stringMatching(/declined/) })
    setAnthropicFetch(async () => new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }), { status: 401, headers: { 'content-type': 'application/json' } }))
    expect(await aiComplete({ ...base, agentRef: 'engine:cap-401' })).toMatchObject({ ok: false, code: 'provider_error', reason: expect.stringMatching(/401/) })
  })
})
