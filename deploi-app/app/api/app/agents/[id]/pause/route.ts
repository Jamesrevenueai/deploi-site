import { NextResponse } from 'next/server'
import { resolveActor, errorResponse, readJson, HttpError } from '@/lib/store/request'
import { agentDashboard, pauseAgent, resumeAgent } from '@/lib/app/contract'
import { agentIdParam } from '@/lib/app/request'
import { assertAppAgent } from '@/lib/store/embedded-gate'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * { paused: boolean }: pause or resume this agent (owners and admins; lib/app/control.ts pauseAgent / resumeAgent: the
 * loop skips it and its own switch is turned off too). Returns the fresh dashboard. The web app's dashboard does the same
 * through a server action; the embedded Shopify app, which has no session cookie, calls this.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const actor = await resolveActor(req, { mutating: true })
    const id = agentIdParam((await ctx.params).id)
    await assertAppAgent(actor, id)
    const body = await readJson(req)
    if (typeof body.paused !== 'boolean') throw new HttpError(400, 'invalid_input', 'paused must be true or false')
    if (body.paused) await pauseAgent(actor, id)
    else await resumeAgent(actor, id)
    return NextResponse.json({ ok: true, paused: body.paused, dashboard: await agentDashboard(actor, id) })
  } catch (e) { return errorResponse(e) }
}
