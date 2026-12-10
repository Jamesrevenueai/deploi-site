/**
 * The redesigned app's API (/api/app/*) inside the Shopify admin. A Shopify session token reaches these endpoints
 * (lib/store/request.ts resolveActor), and the embedded Command center, Agent library and agent dashboard use them; so
 * for a Shopify session (lib/app/scope.ts, lib/store/embedded-gate.ts):
 *  - the workspace is always the store (?workspace=office and choosing Office are 404),
 *  - the agents are this shop's correction-engine agents from an embedded template or built from a description only:
 *    a library / pack agent, an Office agent or an engine agent of a hidden template is a 404 on every agent endpoint
 *    and is never listed; needs-you, done-with-proof and the team list only those agents,
 *  - the team-wide views (team chat, the team room, what the team learned) are 404,
 * while the Deploi web app (a signed-in merchant) still sees every agent of both sides.
 */
import '../merchant/env'
process.env.AGENT_MAIL_DOMAIN ||= 'agents.getdeploi.test' // template agents get their own mailbox
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prepareDb } from '../db/helpers'
import { admin } from '../../lib/db'
import { signSessionToken } from '../../lib/connectors/shopify/auth'
import { createAgent } from '../../lib/agents/lifecycle'
import { templatePolicy } from '../../lib/agents/templates'
import { commandCenter } from '../../lib/app/contract'
import { isEmbeddedAgent, embeddedHref } from '../../lib/app/scope'
import type { AgentSource } from '../../lib/app/team'
import { NW, merchantActor, resetMerchant } from '../merchant/helpers'
import { POST as agentsPost } from '../../app/api/store/agents/route'
import { POST as agentActionPost } from '../../app/api/store/agents/[id]/[action]/route'
import { GET as ccGet } from '../../app/api/app/command-center/route'
import { GET as wsGet, POST as wsPost } from '../../app/api/app/workspace/route'
import { GET as agentGet } from '../../app/api/app/agents/[id]/route'
import { POST as autonomyPost } from '../../app/api/app/agents/[id]/autonomy/route'
import { GET as instrGet, POST as instrPost } from '../../app/api/app/agents/[id]/instructions/route'
import { GET as chatGet, POST as chatPost } from '../../app/api/app/agents/[id]/chat/route'
import { POST as runPost } from '../../app/api/app/agents/[id]/run/route'
import { POST as taskPost } from '../../app/api/app/agents/[id]/tasks/route'
import { POST as pausePost } from '../../app/api/app/agents/[id]/pause/route'
import { GET as teamChatGet, POST as teamChatPost } from '../../app/api/app/chat/route'
import { GET as roomGet } from '../../app/api/app/room/route'
import { GET as learnedGet } from '../../app/api/app/learned/route'
import { POST as needsPost } from '../../app/api/app/needs-you/[id]/route'

const src = (over: Partial<AgentSource>): AgentSource => ({
  id: 'store:x', kind: 'store', workspace: 'store', name: 'x', area: 'x', job: 'x', createdAt: new Date(0).toISOString(), key: 'x', loopKey: null,
  officeAgentId: null, engineAgentId: 'e1', on: true, offReason: null, derivedAutonomy: 'ask_first', libraryPermission: null, officeTiers: null,
  engineApprovalMode: 'draft', actions: [], connectionId: 'c1', templateKey: null, ...over,
})

describe('which agents a Shopify session may see', () => {
  it('only engine agents of the shop’s own connection, from an embedded template or built from a description', () => {
    expect(isEmbeddedAgent(src({}), 'c1')).toBe(true)
    for (const t of ['inventory_watcher', 'supplier_chaser', 'store_health_checker']) expect(isEmbeddedAgent(src({ templateKey: t }), 'c1'), t).toBe(true)
    for (const t of ['competitor_watcher', 'supplier_coordinator']) expect(isEmbeddedAgent(src({ templateKey: t }), 'c1'), t).toBe(false)
    expect(isEmbeddedAgent(src({}), 'c2')).toBe(false) // another store of the organization
    expect(isEmbeddedAgent(src({}), null)).toBe(false)
    expect(isEmbeddedAgent(src({ id: 'store:inventory_watcher', key: 'inventory_watcher', loopKey: 'inventory_watcher', engineAgentId: null }), 'c1')).toBe(false) // library agent
    expect(isEmbeddedAgent(src({ id: 'store:order_tracker', loopKey: 'order_tracker', engineAgentId: 'e2' }), 'c1')).toBe(false) // library agent with its engine agent
    expect(isEmbeddedAgent(src({ id: 'office:o1', kind: 'office', workspace: 'office', officeAgentId: 'o1', engineAgentId: null, connectionId: null }), 'c1')).toBe(false)
    expect(isEmbeddedAgent(src({ id: 'pack:p', kind: 'pack', workspace: 'office', loopKey: 'p', engineAgentId: null, connectionId: null }), 'c1')).toBe(false)
  })

  it('proof and library links point at embedded pages', () => {
    expect(embeddedHref('/store/work/DC-12')).toBe('/shopify/activity')
    expect(embeddedHref('/store/completed')).toBe('/shopify/activity')
    expect(embeddedHref('/store/team/inventory_watcher')).toBe('/shopify/agents')
    expect(embeddedHref('/shopify/issues/1')).toBe('/shopify/issues/1')
  })
})

const ready = await prepareDb()
const SECRET = process.env.SHOPIFY_API_SECRET!
const KEY = process.env.SHOPIFY_API_KEY!
const shopify = (url: string, method = 'GET', body?: unknown) => new Request(`http://localhost${url}`, {
  method, headers: { authorization: `Bearer ${signSessionToken({ dest: `https://${NW.domain}`, sub: '7' }, SECRET, KEY)}`, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}),
})
const ctx = <T,>(p: T) => ({ params: Promise.resolve(p) })
const enc = encodeURIComponent

describe.skipIf(!ready)('the /api/app endpoints for a Shopify session', () => {
  const ids = { template: '', custom: '', hidden: '', office: '' }
  const LIBRARY = 'store:inventory_watcher'
  const clean = () => admin(async db => {
    for (const t of ['agent_profiles', 'agent_instructions', 'app_workspace_prefs', 'agent_chat_messages']) await db.query(`delete from ${t} where org_id = $1`, [NW.org])
    await db.query(`delete from office_agents where org_id = $1 and created_by = 'test:app-gating'`, [NW.org])
    await db.query(`delete from cases where org_id = $1 and kind = 'owner_task'`, [NW.org])
  })

  beforeAll(async () => {
    await resetMerchant(NW); await clean()
    // an agent from an embedded template, created inside Shopify exactly as the library's switch leads to (drafts only, waits for a grant)
    const r = await agentsPost(shopify('/api/store/agents', 'POST', { template: 'inventory_watcher', connectionId: NW.conn, notify: 'owner@northwind-goods.example' }))
    const created = await r.json()
    expect(r.status, JSON.stringify(created)).toBe(200)
    ids.template = `store:${created.agentId}`
    // the merchant reads and grants it (drafts only), as the create flow asks
    const g = await agentActionPost(shopify('/x', 'POST', { policyId: created.policyId, policyHash: created.policyHash }), ctx({ id: created.agentId, action: 'grant' }))
    expect(g.status, JSON.stringify(await g.clone().json())).toBe(200)
    const owner = await merchantActor(NW)
    // built from a description (no template) and one from a template that is hidden inside Shopify (created on the web app)
    const custom = await createAgent(owner, { name: 'Stock Keeper', taskText: 'Keep stock right', policy: templatePolicy('store_health_checker', { connectionId: NW.conn, timezone: 'UTC', notify: 'owner@northwind-goods.example' }), mailbox: true })
    ids.custom = `store:${custom.agentId}`
    const hidden = await createAgent(owner, { name: 'Rival Watch', taskText: 'Watch rivals', policy: templatePolicy('store_health_checker', { connectionId: NW.conn, timezone: 'UTC', notify: 'owner@northwind-goods.example' }), mailbox: true, templateKey: 'competitor_watcher' })
    ids.hidden = `store:${hidden.agentId}`
    const o = await admin(db => db.one<{ id: string }>(`insert into office_agents (org_id, kind, name, status, created_by) values ($1, 'lead_followup', 'Lead Follow-up', 'draft', 'test:app-gating') returning id`, [NW.org]))
    ids.office = `office:${o!.id}`
  })
  afterAll(clean)

  it('the Command center is the store side of this shop, with its embedded agents only', async () => {
    const r = await ccGet(shopify('/api/app/command-center?workspace=store&details=1'))
    expect(r.status).toBe(200)
    const cc = await r.json() as { workspace: string; team: { id: string }[]; needsYou: { agent: { id: string | null } }[]; doneWithProof: { agent: { id: string | null }; proof: { href: string } }[]; details: { stats: { doneSeries: number[] }; workspaceName: string } }
    expect(cc.workspace).toBe('store')
    expect(cc.team.map(a => a.id).sort()).toEqual([ids.template, ids.custom].sort())
    const allowed = new Set([ids.template, ids.custom])
    expect(cc.needsYou.every(i => i.agent.id !== null && allowed.has(i.agent.id))).toBe(true)
    expect(cc.doneWithProof.every(d => d.agent.id !== null && allowed.has(d.agent.id) && d.proof.href.startsWith('/shopify/'))).toBe(true)
    expect(cc.details.stats.doneSeries).toHaveLength(7)
    expect(cc.details.workspaceName).toBeTruthy()
    // no side can be asked for: the default is the store, Office is a 404
    expect((await (await ccGet(shopify('/api/app/command-center'))).json()).workspace).toBe('store')
    expect((await ccGet(shopify('/api/app/command-center?workspace=office'))).status).toBe(404)
  })

  it('the workspace is always the store; choosing Office is a 404 and stores nothing', async () => {
    expect(await (await wsGet(shopify('/api/app/workspace'))).json()).toMatchObject({ ok: true, workspace: 'store' })
    expect((await wsPost(shopify('/api/app/workspace', 'POST', { workspace: 'office' }))).status).toBe(404)
    expect(await admin(db => db.one('select count(*)::int as n from app_workspace_prefs where org_id = $1', [NW.org]))).toEqual({ n: 0 })
  })

  it('a library agent, an Office agent and a hidden template’s agent are 404 on every agent endpoint', async () => {
    for (const id of [LIBRARY, ids.office, ids.hidden]) {
      const e = enc(id)
      const calls: [string, Promise<Response>][] = [
        ['dashboard', agentGet(shopify(`/api/app/agents/${e}`), ctx({ id: e }))],
        ['autonomy', autonomyPost(shopify('/x', 'POST', { autonomy: 'ask_first' }), ctx({ id: e }))],
        ['instructions', instrGet(shopify('/x'), ctx({ id: e }))],
        ['add instruction', instrPost(shopify('/x', 'POST', { text: 'Never' }), ctx({ id: e }))],
        ['chat history', chatGet(shopify('/x'), ctx({ id: e }))],
        ['chat', chatPost(shopify('/x', 'POST', { text: 'status' }), ctx({ id: e }))],
        ['run', runPost(shopify('/x', 'POST'), ctx({ id: e }))],
        ['task', taskPost(shopify('/x', 'POST', { text: 'Check it' }), ctx({ id: e }))],
        ['pause', pausePost(shopify('/x', 'POST', { paused: true }), ctx({ id: e }))],
      ]
      for (const [what, res] of calls) expect((await res).status, `${id} ${what}`).toBe(404)
    }
    // nothing was written for them
    expect(await admin(db => db.one('select count(*)::int as n from agent_instructions where org_id = $1', [NW.org]))).toEqual({ n: 0 })
    expect(await admin(db => db.one('select count(*)::int as n from agent_profiles where org_id = $1 and paused_at is not null', [NW.org]))).toEqual({ n: 0 })
  })

  it('this shop’s agents answer: the dashboard, instructions, chat, and pause / resume', async () => {
    const e = enc(ids.template)
    const r = await agentGet(shopify(`/api/app/agents/${e}`), ctx({ id: e }))
    expect(r.status).toBe(200)
    const d = (await r.json()).dashboard as { agent: { id: string; name: string }; work: { proof: { href: string } | null }[] }
    expect(d.agent).toMatchObject({ id: ids.template, name: 'Inventory Watcher' })
    expect(d.work.every(w => !w.proof || w.proof.href.startsWith('/shopify/'))).toBe(true)
    expect((await instrPost(shopify('/x', 'POST', { text: 'Never touch pre-orders' }), ctx({ id: e }))).status).toBe(200)
    expect((await chatPost(shopify('/x', 'POST', { text: 'status' }), ctx({ id: e }))).status).toBe(200)
    let p = await pausePost(shopify('/x', 'POST', { paused: true }), ctx({ id: e }))
    expect(p.status).toBe(200)
    expect((await p.json()).dashboard.agent.status).toBe('off')
    expect(await admin(db => db.one('select status from agents where id = $1', [ids.template.slice(6)]))).toEqual({ status: 'paused' })
    p = await pausePost(shopify('/x', 'POST', { paused: false }), ctx({ id: e }))
    expect(await p.json()).toMatchObject({ ok: true, paused: false, dashboard: { agent: { status: expect.not.stringMatching(/^off$/) } } })
    expect(await admin(db => db.one('select status from agents where id = $1', [ids.template.slice(6)]))).toEqual({ status: 'active' })
    // one still waiting for its first grant: pausing marks it, resuming clears the mark (there is nothing to re-activate)
    const c = enc(ids.custom)
    expect((await pausePost(shopify('/x', 'POST', { paused: true }), ctx({ id: c }))).status).toBe(200)
    expect((await pausePost(shopify('/x', 'POST', { paused: false }), ctx({ id: c }))).status).toBe(200)
    expect((await pausePost(shopify('/x', 'POST', { paused: 'yes' }), ctx({ id: e }))).status).toBe(400)
    expect((await agentGet(shopify('/x'), ctx({ id: enc(ids.custom) }))).status).toBe(200)
  })

  it('the team-wide views are not shown inside Shopify; an item not listed for the shop cannot be decided', async () => {
    expect((await teamChatGet(shopify('/api/app/chat'))).status).toBe(404)
    expect((await teamChatPost(shopify('/api/app/chat', 'POST', { text: 'status', workspace: 'store' }))).status).toBe(404)
    expect((await roomGet(shopify('/api/app/room'))).status).toBe(404)
    expect((await learnedGet(shopify('/api/app/learned'))).status).toBe(404)
    expect((await needsPost(shopify('/x', 'POST', { decision: 'approve' }), ctx({ id: 'library:00000000-0000-0000-0000-000000000000' }))).status).toBe(404)
  })

  it('the Deploi web app is not scoped: the same organization’s web session sees the library, the hidden template and Office agents', async () => {
    const owner = await merchantActor(NW)
    const store = (await commandCenter(owner, 'store')).team.map(a => a.id)
    expect(store).toEqual(expect.arrayContaining([LIBRARY, ids.template, ids.custom, ids.hidden]))
    expect((await commandCenter(owner, 'office')).team.map(a => a.id)).toContain(ids.office)
  })
})
