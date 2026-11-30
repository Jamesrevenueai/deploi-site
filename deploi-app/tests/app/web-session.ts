/**
 * The Deploi web app's signed-in session for the /api/app tests. Those endpoints are the web app's; a Shopify session
 * token reaches them too, but inside Shopify they are scoped to that shop's embedded agents (lib/app/scope.ts, proved in
 * tests/shopify/app-gating.test.ts), so the web app's own behaviour (Office side, library and pack agents, the team room)
 * is tested here as the web app calls it: with its session cookie, outside a Next request.
 *
 * Each test file mocks lib/auth with:
 *   vi.mock('@/lib/auth', async importOriginal => ({ ...(await importOriginal<typeof import('../../lib/auth')>()), ...(await import('./web-session')).authMock }))
 * then signs in with `await signInAs(NW)` (or `signOut()`), and sends requests with `webHeaders()` (same origin, no token).
 */
import type { Session } from '../../lib/session'
import { merchantActor, type NW } from '../merchant/helpers'

const current: { session: Session | null } = { session: null }
const sessions = new Map<string, Session>()

export const authMock = {
  getSession: async () => current.session,
  requireRole: async () => current.session,
}

/** Load the seeded owners' sessions once (async), so `use()` can switch between them synchronously. */
export async function loadSessions(...ms: (typeof NW)[]) {
  for (const m of ms) {
    const a = await merchantActor(m)
    if (a.kind === 'profile') sessions.set(m.domain, a.session)
  }
}

/** The signed-in owner of this store (by its domain) for the requests that follow; null signs out. */
export function use(domain: string | null) {
  current.session = domain ? sessions.get(domain) ?? null : null
  if (domain && !current.session) throw new Error(`no session loaded for ${domain}: call loadSessions first`)
}

export async function signInAs(m: typeof NW) { await loadSessions(m); use(m.domain) }
export function signOut() { use(null) }

/** A same-origin request of the web app (the CSRF check of resolveActor accepts it; no bearer token). */
export const webHeaders = (): Record<string, string> => ({ origin: 'http://localhost', 'content-type': 'application/json' })
