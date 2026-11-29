import { NextResponse } from 'next/server'
import { resolveActor, errorResponse, readJson, HttpError, limitActor } from '@/lib/store/request'
import { listAccounts, providers } from '@/lib/email/queries'
import { startConnect } from '@/lib/email/accounts'
import type { EmailProvider } from '@/lib/email/types'

/** Inside the Shopify admin the Microsoft (Outlook) mailbox is not offered: Outlook is deferred and not part of the Shopify listing.
 *  A provider this server has no keys for is not offered there either, so a reviewer never meets a button that cannot work. */
const HIDDEN_IN_SHOPIFY: EmailProvider[] = ['microsoft']

export const dynamic = 'force-dynamic'

/** Connected email accounts (sender, health, granted permissions, usage) and which providers are available here. ?agent=<id> also lists that agent's own mailbox. */
export async function GET(req: Request) {
  try {
    const actor = await resolveActor(req)
    const list = providers().filter(p => actor.kind !== 'shopify_user' || (!HIDDEN_IN_SHOPIFY.includes(p.provider) && p.configured))
    return NextResponse.json({ ok: true, accounts: await listAccounts(actor, { agentId: new URL(req.url).searchParams.get('agent') }), providers: list })
  } catch (e) { return errorResponse(e) }
}

/** Start connecting an account. Body { provider, read?, accountId? (reconnect), returnTo? }. Returns the provider consent URL. */
export async function POST(req: Request) {
  try {
    const actor = await resolveActor(req, { mutating: true })
    const body = await readJson(req)
    const provider = String(body.provider ?? '') as EmailProvider
    if (!['gmail', 'microsoft', 'synthetic'].includes(provider)) throw new HttpError(400, 'invalid_input', 'unknown provider')
    if (actor.kind === 'shopify_user' && HIDDEN_IN_SHOPIFY.includes(provider)) throw new HttpError(409, 'not_available', 'Outlook is not available in the Shopify app yet')
    await limitActor('oauth_start', actor)
    const r = await startConnect(actor, { provider, read: body.read === true, calendar: body.calendar === true, accountId: typeof body.accountId === 'string' ? body.accountId : null, returnTo: typeof body.returnTo === 'string' ? body.returnTo : null })
    return NextResponse.json({ ok: true, ...r })
  } catch (e) { return errorResponse(e) }
}
