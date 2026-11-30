import { NextResponse } from 'next/server'
import { resolveActor, errorResponse } from '@/lib/store/request'
import { assertNotEmbedded } from '@/lib/store/embedded-gate'
import { learned } from '@/lib/app/contract'

export const dynamic = 'force-dynamic'

/** What Deploi learned the last time it read the business (null when it never has). */
export async function GET(req: Request) {
  try {
    const actor = await resolveActor(req)
    assertNotEmbedded(actor) // the whole-business read (every app, packs, Office): not shown inside Shopify
    return NextResponse.json({ ok: true, learned: await learned(actor) })
  } catch (e) { return errorResponse(e) }
}
