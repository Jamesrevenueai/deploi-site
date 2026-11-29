/**
 * Regulated industries (healthcare, legal, financial): forced Approval Mode at every place an agent system decides
 * whether it may act alone, no Office (patient messages, contacts, calls) for healthcare, and the sign-up
 * classification. Founder decision 2026-11-29.
 */
import '../library/helpers'
import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { prepareDb } from '../db/helpers'
import { admin } from '../../lib/db'
import { NW, HB, merchantActor } from '../merchant/helpers'
import { resetLibrary, actionsOf } from '../library/helpers'
import { classifyIndustry, classForSignup, isRegulated, REGULATED_REASON } from '../../lib/compliance/regulated'
import { modeFor } from '../../lib/autonomy'
import { setMode } from '../../lib/autonomy/settings'
import { effectiveMode } from '../../lib/events/loop'
import { enableProduct } from '../../lib/products'
import { authorizeAgentAction } from '../../lib/engine/authorize'
import { loadAgentContext, qualifies } from '../../lib/agents/plan'
import { setSwitch, setPermission, grantAutoRun } from '../../lib/library/switches'
import { runLibraryAgent } from '../../lib/library/actions'

const ready = await prepareDb()

describe('classification (no database needed)', () => {
  it('typed descriptions: healthcare first, then legal, then financial; everything else is general', () => {
    for (const t of ['ABA therapy for kids', 'Dental practice', 'In-home care agency', 'Behavioral health clinic', 'Chiropractor', 'Med spa'])
      expect([t, classifyIndustry(t)]).toEqual([t, 'healthcare'])
    for (const t of ['Family law firm', 'Immigration attorney']) expect([t, classifyIndustry(t)]).toEqual([t, 'legal'])
    for (const t of ['Mortgage broker', 'Bookkeeping and tax prep', 'Insurance agency']) expect([t, classifyIndustry(t)]).toEqual([t, 'financial'])
    for (const t of ['HVAC repair', 'Roofing', 'Candle shop', '', null]) expect(classifyIndustry(t)).toBe('general')
    expect(classifyIndustry('health insurance broker')).toBe('healthcare') // the stricter data rule wins
  })

  it('sign-up: a regulated choice is regulated; a general choice with a regulated description becomes regulated, never the reverse', () => {
    expect(classForSignup('healthcare', '')).toMatchObject({ cls: 'healthcare' })
    expect(classForSignup('legal', 'we do HVAC')).toMatchObject({ cls: 'legal' })
    expect(classForSignup('home_services', '')).toMatchObject({ cls: 'general' })
    expect(classForSignup('home_services', 'and a dental clinic')).toMatchObject({ cls: 'healthcare' })
    expect(classForSignup('other', 'Pediatric therapy')).toMatchObject({ cls: 'healthcare', label: 'Pediatric therapy' })
    expect(classForSignup('made-up', '')).toMatchObject({ cls: 'general' })
  })
})

const setClass = (org: string, cls: string) => admin(db => db.query('update agencies set industry_class = $2 where id = $1', [org, cls]))

describe.skipIf(!ready)('forced Approval Mode for regulated organizations', () => {
  beforeEach(async () => { await setClass(NW.org, 'general'); await setClass(HB.org, 'general'); await admin(db => db.query('delete from org_action_modes where org_id = any($1::uuid[])', [[NW.org, HB.org]])) })
  afterAll(async () => { if (ready) { await setClass(NW.org, 'general'); await setClass(HB.org, 'general') } })

  it('unknown classes are refused by the database; only the four classes exist', async () => {
    await expect(setClass(NW.org, 'retail')).rejects.toThrow()
    expect(await admin(db => isRegulated(db, NW.org))).toBe(false)
  })

  it('autonomy modes: every action type asks first, and owners cannot choose act_and_tell; another organization is unaffected', async () => {
    await setClass(NW.org, 'healthcare')
    for (const t of ['send_customer_email', 'update_listing', 'w1_test_action']) expect(await admin(db => modeFor(db, NW.org, t))).toBe('ask_first')
    expect(await admin(db => modeFor(db, HB.org, 'send_customer_email'))).toBe('act_and_tell')
    const owner = await merchantActor(NW)
    await expect(setMode(owner, 'send_customer_email', 'act_and_tell')).rejects.toMatchObject({ code: 'invalid_input', message: expect.stringMatching(/regulated industry/) })
  })

  it('pack loops ask first even when the owner gave the agent full autonomy', async () => {
    await setClass(NW.org, 'legal')
    expect(await admin(db => effectiveMode(db, NW.org, 'send_customer_email', 'autonomous'))).toBe('ask_first')
    await setClass(NW.org, 'general')
    expect(await admin(db => effectiveMode(db, NW.org, 'send_customer_email', 'autonomous'))).toBe('act_and_tell')
  })

  it('engine agents: a store change that a standing grant covers goes to review, and the "without asking" tier is refused at the moment of acting', async () => {
    const agent = await admin(db => db.one<{ id: string }>(`select a.id from agents a join agent_policies p on p.id = a.active_policy_id where a.org_id = $1 and a.status = 'active' and p.policy->>'approvalMode' = 'autonomous' limit 1`, [NW.org]))
    expect(agent, 'seeded autonomous agent (Stock Guardian)').toBeTruthy()
    await setClass(NW.org, 'financial')
    const ctx = await admin(db => loadAgentContext(db, agent!.id))
    expect(ctx?.regulated).toBe(true)
    const actionKey = `${ctx!.policy.correctionTypes[0]}:${'inventoryPolicy'}`
    const q = qualifies(ctx!, { actionKey, change: { field: 'inventoryPolicy', from: 'CONTINUE', to: 'DENY' }, record: { productId: 'p1', productTags: [] } as never, counts: { run: 0, day: 0 } })
    expect(q.covered).toBe(false)
    expect(q.blockers).toContain(REGULATED_REASON)
    const az = await admin(db => authorizeAgentAction(db, { agentId: agent!.id, action: { tool: 'email', taskKey: 'any', tier: 'send_autonomous' } }))
    expect(az).toMatchObject({ ok: false, code: 'regulated' })
  })

  it('library agents: auto-run grants cannot be created, and an existing one is ignored: the write waits for approval', async () => {
    await resetLibrary(NW, 'pro')
    const actor = await merchantActor(NW)
    await setSwitch(actor, 'listing_writer', true)
    await setPermission(actor, 'listing_writer', 'act')
    await grantAutoRun(actor, 'listing_writer', 'draft_description', 5) // granted while general
    await setClass(NW.org, 'healthcare')
    await expect(grantAutoRun(actor, 'listing_writer', 'draft_title', 5)).rejects.toMatchObject({ message: expect.stringMatching(/regulated industry/) })
    await runLibraryAgent({ orgId: NW.org, agentKey: 'listing_writer', trigger: 'test', actor: actor.label, now: new Date('2026-11-29T12:00:00Z') })
    const rows = await actionsOf(NW, 'listing_writer')
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.filter(r => r.mode === 'auto')).toEqual([])
    expect(rows.some(r => String(r.permission_basis).includes('regulated industry'))).toBe(true)
  })

  it('no patient data: Office (messages, contacts, calls) cannot be enabled for healthcare; legal and financial can, under Approval Mode', async () => {
    await setClass(NW.org, 'healthcare')
    await expect(admin(db => enableProduct(db, NW.org, 'office', 'test'))).rejects.toMatchObject({ code: 'forbidden', message: expect.stringMatching(/patient information/) })
    await setClass(HB.org, 'legal')
    await admin(db => enableProduct(db, HB.org, 'office', 'test'))
    await admin(db => db.query(`delete from org_products where org_id = $1 and product = 'office' and enabled_by = 'test'`, [HB.org]))
  })
})
