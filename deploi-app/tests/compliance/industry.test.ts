/**
 * The regulated-industry lock (founder decision 5, 2026-11-29). Healthcare, legal and financial organizations run in
 * forced Approval Mode, enforced in code at every place an agent could act on its own:
 *  - the owner's per-action mode (setMode refuses "act and tell"; listModes shows ask_first and the lock)
 *  - the mode a loop runs in (modeFor and effectiveMode, even over a stored "act and tell" or an agent's own level)
 *  - the one authorization check at the moment of acting (a "without asking" tier is denied with code 'regulated',
 *    while approved work still goes through)
 * The class is self-declared or staff-set; an undeclared organization whose name names a regulated field is treated
 * as regulated until staff confirm otherwise, and self-declaring "general" does not lift that.
 */
import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { prepareDb } from '../db/helpers'
import { admin } from '../../lib/db'
import { inferIndustry, orgIndustry, declareIndustry, setIndustryByStaff, healthPrivacyViolations } from '../../lib/compliance/industry'
import { orgPacks } from '../../lib/packs/settings'
import { startConnect } from '../../lib/email/accounts'
import { modeFor } from '../../lib/autonomy'
import { setMode, listModes } from '../../lib/autonomy/settings'
import { effectiveMode } from '../../lib/events/loop'
import { authorizeAgentAction, type AgentAction } from '../../lib/engine/authorize'
import { merchantActor, resetMerchant } from '../merchant/helpers'
import { NW, grantedAgent, cleanInfra, UNTIL } from '../infra/helpers'

const ready = await prepareDb()
const OVERSELL = 'shopify.variant.set_inventory_policy'
let originalName = ''

async function setOrg(fields: { name?: string; industry_class?: string | null; industry_source?: string | null }) {
  await admin(db => db.query(`update agencies set name = coalesce($2, name), industry_class = $3, industry_source = $4 where id = $1`,
    [NW.org, fields.name ?? null, fields.industry_class ?? null, fields.industry_source ?? null]))
}

describe('inferIndustry', () => {
  it('names regulated fields, and leaves ordinary shops alone', () => {
    expect(inferIndustry('Sunrise Pediatric Dental')).toBe('healthcare')
    expect(inferIndustry('Bright Steps ABA Therapy')).toBe('healthcare')
    expect(inferIndustry('Comfort Home Care LLC')).toBe('healthcare')
    expect(inferIndustry('Ortiz & Lee Law Firm')).toBe('legal')
    expect(inferIndustry('Main Street Tax & Accounting')).toBe('financial')
    expect(inferIndustry('Northwind Goods')).toBeNull()
    expect(inferIndustry('Harbor Linen Co.')).toBeNull()
    expect(inferIndustry('')).toBeNull()
  })
})

describe('health_privacy: a healthcare draft never confirms someone is a patient', () => {
  it('flags confirmations of care, leaves ordinary thanks alone', () => {
    expect(healthPrivacyViolations('Thank you for your kind words. We hope your treatment went well!')).toEqual(['your treatment'])
    expect(healthPrivacyViolations('As our patient, you deserve the best.')).toEqual(['As our patient'])
    expect(healthPrivacyViolations('Our therapists helped your son a lot.')).toEqual(['Our therapists helped your son'])
    expect(healthPrivacyViolations('Please check your patient portal.')).toEqual(['patient portal'])
    expect(healthPrivacyViolations('Thank you for the kind review! Please call our office with any questions.')).toEqual([])
  })
})

describe.skipIf(!ready)('the lock in the database paths', () => {
  beforeEach(async () => {
    await cleanInfra(); await resetMerchant(NW)
    if (!originalName) originalName = (await admin(db => db.one<{ name: string }>('select name from agencies where id = $1', [NW.org])))!.name
    await setOrg({ name: originalName, industry_class: null, industry_source: null })
    await admin(db => db.query('delete from org_action_modes where org_id = $1', [NW.org]))
  })
  afterAll(async () => {
    if (!ready) return
    await setOrg({ name: originalName, industry_class: null, industry_source: null })
    await admin(db => db.query('delete from org_action_modes where org_id = $1', [NW.org]))
    await cleanInfra()
  })

  it('class resolution: declared, inferred, staff-cleared', async () => {
    expect(await admin(db => orgIndustry(db, NW.org))).toEqual({ cls: null, source: 'none', regulated: false })
    await admin(db => declareIndustry(db, NW.org, 'healthcare', 'owner@test'))
    expect(await admin(db => orgIndustry(db, NW.org))).toEqual({ cls: 'healthcare', source: 'self_declared', regulated: true })
    // a regulated name wins over a self-declared "general"; only staff can clear it
    await setOrg({ name: 'Sunrise Pediatric Dental' })
    await admin(db => declareIndustry(db, NW.org, 'general', 'owner@test'))
    expect(await admin(db => orgIndustry(db, NW.org))).toMatchObject({ cls: 'healthcare', source: 'inferred', regulated: true })
    await admin(db => setIndustryByStaff(db, NW.org, 'general', 'staff@deploi'))
    expect(await admin(db => orgIndustry(db, NW.org))).toEqual({ cls: 'general', source: 'staff', regulated: false })
    // a later self-declaration never overrides staff
    await admin(db => declareIndustry(db, NW.org, 'financial', 'owner@test'))
    expect(await admin(db => orgIndustry(db, NW.org))).toMatchObject({ source: 'staff', regulated: false })
  })

  it('modes: every action asks first, even over a stored "act and tell" or the agent\'s own level; the owner cannot change it', async () => {
    const actor = await merchantActor(NW)
    await admin(db => db.query(`insert into org_action_modes (org_id, action_type, mode, updated_by) values ($1, 'customer_reply', 'act_and_tell', 'test')`, [NW.org]))
    expect(await admin(db => modeFor(db, NW.org, 'customer_reply'))).toBe('act_and_tell')
    await setOrg({ industry_class: 'legal', industry_source: 'self_declared' })
    expect(await admin(db => modeFor(db, NW.org, 'customer_reply'))).toBe('ask_first')
    expect(await admin(db => effectiveMode(db, NW.org, 'customer_reply', 'act_then_tell'))).toBe('ask_first')
    expect(await admin(db => effectiveMode(db, NW.org, 'listing_update', 'autonomous'))).toBe('ask_first')
    await expect(setMode(actor, 'customer_reply', 'act_and_tell')).rejects.toThrow(/legal businesses run in Approval Mode/)
    expect(await setMode(actor, 'customer_reply', 'ask_first')).toMatchObject({ mode: 'ask_first' })
    const view = await listModes(actor)
    expect(view.approvalLock).toMatch(/legal businesses run in Approval Mode/)
    expect([...view.actions, ...view.money].every(a => a.mode === 'ask_first')).toBe(true)
    expect(view.defaultMode).toBe('ask_first')
  })

  it('healthcare: no pack runs and no mailbox or calendar is read; other regulated classes keep their packs', async () => {
    await admin(db => db.query(`insert into pack_settings (org_id, business_type, packs, updated_by, source) values ($1, 'office', '{office}', 'test', 'owner')
      on conflict (org_id) do update set packs = '{office}', business_type = 'office'`, [NW.org]))
    expect((await admin(db => orgPacks(db, NW.org))).packs).toEqual(['office'])
    await setOrg({ industry_class: 'legal', industry_source: 'self_declared' })
    expect((await admin(db => orgPacks(db, NW.org))).packs).toEqual(['office'])
    await setOrg({ industry_class: 'healthcare', industry_source: 'self_declared' })
    expect((await admin(db => orgPacks(db, NW.org))).packs).toEqual([])
    const actor = await merchantActor(NW)
    await expect(startConnect(actor, { provider: 'gmail', read: true })).rejects.toThrow(/never reads a mailbox/)
    await expect(startConnect(actor, { provider: 'gmail', inbox: true })).rejects.toThrow(/never reads a mailbox/)
    await admin(db => db.query('delete from pack_settings where org_id = $1', [NW.org]))
  })

  it('authorization at the moment of acting: "without asking" is denied (code regulated); approved work still goes through', async () => {
    const actor = await merchantActor(NW)
    const auto = await grantedAgent(actor, NW, 'Auto', { approvalMode: 'autonomous', validUntil: UNTIL, productScope: { mode: 'tags', tags: ['linen'] } })
    const store = (tier: 'send_approved' | 'send_autonomous'): AgentAction => ({ tool: 'store', actionKey: OVERSELL, tier, target: { productId: 'p1', productTags: ['linen'] } })
    const code = async (a: AgentAction) => { const r = await admin(db => authorizeAgentAction(db, { agentId: auto, orgId: NW.org, action: a })); return r.ok ? 'ok' : r.code }
    expect(await code(store('send_autonomous'))).toBe('ok')
    await setOrg({ industry_class: 'financial', industry_source: 'self_declared' })
    expect(await code(store('send_autonomous'))).toBe('regulated')
    expect(await code(store('send_approved'))).toBe('ok')
    // an undeclared organization with a healthcare name is locked too
    await setOrg({ name: 'Comfort Home Care LLC', industry_class: null, industry_source: null })
    expect(await code(store('send_autonomous'))).toBe('regulated')
  })
})
