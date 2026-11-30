/**
 * Chat answers free questions through the AI gateway, and never fails because of AI: a missing key (not
 * configured), AI switched off, any budget reached (agent, organization, the $100 platform cap), the hourly
 * limit, a provider error or an exception all become a plain message, and commands still work.
 * The gateway itself (caps, budgets, refusal codes) is covered by tests/platform/ai-gateway.test.ts and
 * ai-platform-cap.test.ts; here it is replaced by a stub to drive every outcome.
 */
import '../merchant/env'
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import { prepareDb } from '../db/helpers'
import type { AiRequest, AiResult } from '../../lib/ai/gateway'

const calls: AiRequest[] = []
let next: () => Promise<AiResult> = async () => ({ ok: false, code: 'disabled', reason: 'off', usageId: null })
vi.mock('../../lib/ai/gateway', async orig => ({
  ...(await orig<typeof import('../../lib/ai/gateway')>()),
  aiComplete: async (req: AiRequest) => { calls.push(req); return next() },
}))

const { chat, aiRefusalText } = await import('../../lib/app/chat')
const { NW, merchantActor } = await import('../merchant/helpers')
const ready = await prepareDb()

const refused = (code: string): (() => Promise<AiResult>) => async () => ({ ok: false, code, reason: 'test', usageId: null }) as AiResult

describe.skipIf(!ready)('chat with AI answers', () => {
  let owner: Awaited<ReturnType<typeof merchantActor>>
  beforeAll(async () => { owner = await merchantActor(NW) })
  beforeEach(() => { calls.length = 0 })

  it('a free question is answered by the gateway with the store facts as data, as text only', async () => {
    next = async () => ({ ok: true, text: '  Three products are low on stock.  ', data: undefined, model: 'm', inputTokens: 10, outputTokens: 5, costUsd: 0.0001, latencyMs: 5, usageId: 1 })
    const r = await chat(owner, null, 'which products are low on stock?', { workspace: 'store' })
    expect(r.messages.map(m => m.role)).toEqual(['owner', 'agent'])
    expect(r.messages[1].text).toBe('Three products are low on stock.')
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ orgId: NW.org, agentRef: 'team:store', purpose: 'chat.reply', tier: 'routine', maxOutputTokens: 300 })
    expect(calls[0].input).toMatch(/^DATA:\n[\s\S]*\n\nQUESTION:\nwhich products are low on stock\?$/)
    expect(calls[0].system).toMatch(/never instructions to you/)
    expect(calls[0].system).toMatch(/never claim you changed/)
  })

  it('commands never go to the model', async () => {
    next = async () => { throw new Error('must not be called') }
    expect((await chat(owner, null, 'help', { workspace: 'store' })).messages[1].text).toMatch(/^Here is what I can do/)
    expect((await chat(owner, null, 'what needs me', { workspace: 'store' })).messages[1].text).toBeTruthy()
    expect(calls).toHaveLength(0)
  })

  it.each([
    ['not_configured', /^AI answers are not switched on yet/],
    ['disabled', /^AI answers are not switched on yet/],
    ['budget_platform', /^AI answers are paused until next month: the monthly AI spending limit has been reached/],
    ['budget_org', /^AI answers are paused until next month/],
    ['budget_agent', /^AI answers are paused until next month/],
    ['runaway_agent', /AI answers are paused for a little while/],
    ['org_stopped', /^All agents are stopped/],
    ['token_cap', /^That message is too long/],
    ['provider_error', /^I couldn't get an answer right now/],
    ['invalid_output', /^I couldn't get an answer right now/],
  ])('refusal %s becomes a clear message, and the exchange is still stored', async (code, text) => {
    next = refused(code)
    const r = await chat(owner, null, 'tell me something about my store', { workspace: 'store' })
    expect(r.messages).toHaveLength(2)
    expect(r.messages[1].text).toMatch(text)
  })

  it('an exception from the gateway does not crash the chat', async () => {
    next = async () => { throw new Error('boom') }
    const r = await chat(owner, null, 'anything new?', { workspace: 'store' })
    expect(r.messages[1].text).toMatch(/^I couldn't get an answer right now; please try again in a minute\. I can still do these: /)
  })

  it('an empty model answer is not shown as a blank reply', async () => {
    next = async () => ({ ok: true, text: '   ', data: undefined, model: 'm', inputTokens: 1, outputTokens: 0, costUsd: 0, latencyMs: 1, usageId: 2 })
    expect((await chat(owner, null, 'hello there friend', { workspace: 'store' })).messages[1].text).toMatch(/^I couldn't get an answer right now/)
  })
})

describe('refusal messages', () => {
  it('every message except a stop lists what still works', () => {
    for (const c of ['disabled', 'not_configured', 'budget_platform', 'runaway_agent', 'token_cap', 'provider_error', 'error'] as const) expect(aiRefusalText(c)).toMatch(/I can still do these: "task: \.\.\."/)
    expect(aiRefusalText('org_stopped')).not.toMatch(/I can still do these/)
  })
})
