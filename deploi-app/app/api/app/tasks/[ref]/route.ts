import { NextResponse } from 'next/server'
import { resolveActor, errorResponse, readJson } from '@/lib/store/request'
import { finishTask } from '@/lib/app/contract'
import { assertAppTask } from '@/lib/store/embedded-gate'

export const dynamic = 'force-dynamic'

/** { op: "done" | "cancel" }: close a task you gave an agent. */
export async function POST(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  try {
    const actor = await resolveActor(req, { mutating: true })
    const ref = (await ctx.params).ref
    await assertAppTask(actor, ref)
    const body = await readJson(req)
    return NextResponse.json({ ok: true, task: await finishTask(actor, ref, body.op) })
  } catch (e) { return errorResponse(e) }
}
