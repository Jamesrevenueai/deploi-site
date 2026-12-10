import { NextResponse } from 'next/server'
import { resolveActor, errorResponse, HttpError } from '@/lib/store/request'
import { commandCenter, getWorkspace } from '@/lib/app/contract'
import { assertAppWorkspace, fromShopifyAdmin } from '@/lib/store/embedded-gate'

export const dynamic = 'force-dynamic'

/**
 * Hero numbers, what needs you, done with proof, the team and the allowance for one side (?workspace=store|office; default:
 * the person's own). Inside Shopify: the store side of that shop only (lib/app/scope.ts); ?workspace=office is a 404.
 * ?details=1 adds what the page around it shows (CommandStats, the time zone, the store's name, the organization stop).
 */
export async function GET(req: Request) {
  try {
    const actor = await resolveActor(req)
    const params = new URL(req.url).searchParams
    const q = params.get('workspace')
    if (q !== null && q !== 'store' && q !== 'office') throw new HttpError(400, 'invalid_input', 'workspace must be store or office')
    assertAppWorkspace(actor, q)
    const workspace = fromShopifyAdmin(actor) ? 'store' : q ?? (await getWorkspace(actor)).workspace
    const cc = await commandCenter(actor, workspace)
    if (params.get('details') !== '1') return NextResponse.json({ ok: true, ...cc })
    const { commandDetails } = await import('@/lib/app/command-stats')
    return NextResponse.json({ ok: true, ...cc, details: await commandDetails(actor, workspace) })
  } catch (e) { return errorResponse(e) }
}
