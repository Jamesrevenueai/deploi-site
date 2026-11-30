import { NextResponse } from 'next/server'
import { resolveActor, errorResponse, readJson } from '@/lib/store/request'
import { getWorkspace, setWorkspace } from '@/lib/app/contract'
import { assertAppWorkspace, fromShopifyAdmin } from '@/lib/store/embedded-gate'

export const dynamic = 'force-dynamic'

/** Which side of the app this person sees (store | office), the organization's default, and whether they chose it. Inside Shopify: always the store. */
export async function GET(req: Request) {
  try {
    const actor = await resolveActor(req)
    if (fromShopifyAdmin(actor)) return NextResponse.json({ ok: true, workspace: 'store', default: 'store', chosen: false })
    return NextResponse.json({ ok: true, ...(await getWorkspace(actor)) })
  } catch (e) { return errorResponse(e) }
}

/** { workspace: 'store' | 'office' }: this person's own choice (any member). Inside Shopify there is no Office side (404). */
export async function POST(req: Request) {
  try {
    const actor = await resolveActor(req, { mutating: true })
    const body = await readJson(req)
    assertAppWorkspace(actor, body.workspace)
    if (fromShopifyAdmin(actor)) return NextResponse.json({ ok: true, workspace: 'store' })
    return NextResponse.json({ ok: true, ...(await setWorkspace(actor, body.workspace)) })
  } catch (e) { return errorResponse(e) }
}
