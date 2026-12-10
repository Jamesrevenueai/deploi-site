/**
 * What the /api/app feeds show to a request from inside the Shopify admin (an App Bridge session token,
 * actor.kind === 'shopify_user'). The embedded app is the Store side of one shop only (lib/shopify/embedded.ts):
 *  - the workspace is always 'store' (no Office side, no Office data),
 *  - the agents are the correction-engine agents working on THAT shop's connection, created from a template offered
 *    inside Shopify (EMBEDDED_TEMPLATES) or built from a description; library / pack agents (their live store reader
 *    is not wired), Office agents and engine agents of hidden templates or of another store are not shown,
 *  - everything listed (needs-you, done with proof, the team) belongs to one of those agents, and links point at
 *    embedded pages.
 * Requests from the Deploi web app (session cookie) get no scope and see everything, as before.
 */
import type { Db } from '../db'
import type { Actor } from '../engine/actor'
import { isEmbeddedTemplate } from '../shopify/embedded-templates'
import type { AgentSource } from './team'

export type AppScope = { shop: string; connectionId: string | null; allowed: Set<string> }

export const fromShopifyAdmin = (actor: Actor): actor is Extract<Actor, { kind: 'shopify_user' }> => actor.kind === 'shopify_user'

/** May this agent be shown inside the Shopify admin of the shop whose connection is `connectionId`? */
export function isEmbeddedAgent(src: AgentSource, connectionId: string | null): boolean {
  return src.kind === 'store' && src.workspace === 'store' && !src.loopKey && Boolean(src.engineAgentId) && !src.officeAgentId
    && connectionId !== null && src.connectionId === connectionId && (!src.templateKey || isEmbeddedTemplate(src.templateKey))
}

/** The shop's active connection in the actor's organization (null when it has none). */
export async function shopConnection(db: Db, orgId: string, shop: string): Promise<string | null> {
  const c = await db.one<{ id: string }>(`select id from store_connections where org_id = $1 and platform = 'shopify' and external_id = $2 and status = 'active' order by created_at limit 1`, [orgId, shop])
  return c?.id ?? null
}

/** null for the Deploi web app; for a Shopify session, the shop and the agent ids it may see. */
export async function appScope(db: Db, actor: Actor, orgId: string, sources: AgentSource[]): Promise<AppScope | null> {
  if (!fromShopifyAdmin(actor)) return null
  const connectionId = await shopConnection(db, orgId, actor.shop)
  return { shop: actor.shop, connectionId, allowed: new Set(sources.filter(s => isEmbeddedAgent(s, connectionId)).map(s => s.id)) }
}

/** Links inside the embedded app: proof and library pages of the web app have embedded counterparts. */
export function embeddedHref(href: string): string {
  if (href.startsWith('/store/team')) return '/shopify/agents'
  // a case page (/store/work/:ref) or the proof log: the embedded Activity page lists every change with its before / after
  if (href.startsWith('/store')) return '/shopify/activity'
  return href
}
