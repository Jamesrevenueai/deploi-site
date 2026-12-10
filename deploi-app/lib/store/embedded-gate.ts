/**
 * The store API side of embedded-app gating (lib/shopify/embedded.ts). A request authenticated with a
 * Shopify session token comes from inside the Shopify admin, so it may use only what the embedded app
 * shows; anything hidden answers 404 exactly as if it did not exist. Requests from the Deploi web app
 * (session cookie) are never affected.
 */
import type { Actor } from '../engine/actor'
import { HttpError } from './request'
import { isEmbeddedFeatureReady, isEmbeddedTemplate, isShopifyLibraryAgent, type EmbeddedFeatureKey } from '../shopify/embedded'

export const fromShopifyAdmin = (actor: Actor): actor is Extract<Actor, { kind: 'shopify_user' }> => actor.kind === 'shopify_user'

const hidden = () => new HttpError(404, 'not_found', 'not found')

/** Refuse a hidden feature to a Shopify session (404). */
export function assertEmbeddedFeature(actor: Actor, key: EmbeddedFeatureKey) {
  if (fromShopifyAdmin(actor) && !isEmbeddedFeatureReady(key)) throw hidden()
}

/** Refuse a library agent that is not shown inside Shopify (404). */
export function assertEmbeddedLibraryAgent(actor: Actor, key: string) {
  if (!fromShopifyAdmin(actor)) return
  assertEmbeddedFeature(actor, 'team')
  if (!isShopifyLibraryAgent(key)) throw hidden()
}

/** Refuse an engine template that is not offered inside Shopify (404). */
export function assertEmbeddedTemplate(actor: Actor, key: string) {
  if (fromShopifyAdmin(actor) && !isEmbeddedTemplate(key)) throw hidden()
}

/** Templates to list for this actor. */
export function templatesFor<T extends { key: string }>(actor: Actor, all: readonly T[]): T[] {
  return fromShopifyAdmin(actor) ? all.filter(t => isEmbeddedTemplate(t.key)) : [...all]
}

/** A feature that exists only for hidden templates (purchase orders, competitor checks): 404 for a Shopify session. */
export function assertNotEmbedded(actor: Actor) {
  if (fromShopifyAdmin(actor)) throw hidden()
}

// ---------------------------------------------------------------- the redesigned app's API (/api/app/*)
// A Shopify session sees the Store side of its own shop only (lib/app/scope.ts): the feeds filter themselves, and these
// refuse, with the same 404 as an unknown id, an agent, item, task or side that is not shown inside Shopify.

/** The Office side does not exist inside Shopify. */
export function assertAppWorkspace(actor: Actor, workspace: unknown) {
  if (fromShopifyAdmin(actor) && workspace !== null && workspace !== undefined && workspace !== 'store') throw hidden()
}

/** An agent of the redesigned app (TeamAgent id) that is not one of this shop's embedded agents: 404. */
export async function assertAppAgent(actor: Actor, id: string) {
  if (!fromShopifyAdmin(actor)) return
  const { admin } = await import('../db')
  const { teamState } = await import('../app/team')
  const { appScope } = await import('../app/scope')
  const ok = await admin(async db => { const st = await teamState(db, actor.orgId); return (await appScope(db, actor, actor.orgId, st.sources))!.allowed.has(id) })
  if (!ok) throw hidden()
}

/** A needs-you item that is not listed for this shop: 404 (it is decided only through what the embedded app shows). */
export async function assertAppNeedsYou(actor: Actor, id: string) {
  if (!fromShopifyAdmin(actor)) return
  const { needsYou } = await import('../app/feeds')
  if (!(await needsYou(actor, 'store')).some(i => i.id === id)) throw hidden()
}

/** A task (owner_task case) that does not belong to one of this shop's embedded agents: 404. */
export async function assertAppTask(actor: Actor, ref: string) {
  if (!fromShopifyAdmin(actor)) return
  const { admin } = await import('../db')
  const { teamState, refOfCase } = await import('../app/team')
  const { appScope } = await import('../app/scope')
  const ok = await admin(async db => {
    const c = await db.one<{ agent_kind: string | null; agent_ref: string | null; dedupe_key: string; records: { type: string; id: string }[] }>(
      'select agent_kind, agent_ref, dedupe_key, records from cases where org_id = $1 and ref = $2', [actor.orgId, ref])
    if (!c) return true // unknown: the task logic answers its own not-found
    const st = await teamState(db, actor.orgId)
    const owner = refOfCase(st.idx, c)
    return owner !== null && (await appScope(db, actor, actor.orgId, st.sources))!.allowed.has(owner)
  })
  if (!ok) throw hidden()
}
