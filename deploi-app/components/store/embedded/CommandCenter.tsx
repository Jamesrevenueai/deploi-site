'use client'
/**
 * The Command center inside the Shopify admin (/shopify): the approved design (design-ref/app-command-center.store.html)
 * through the web app's own component, loaded client-side with the App Bridge id token. The API scopes it to this shop's
 * agents (lib/app/scope.ts): no Office side, no library agents, no plan or usage box. Every number is real.
 */
import type { CommandCenter as Data } from '@/lib/app/contract'
import type { CommandDetails } from '@/lib/app/command-stats'
import { CommandCenter, type CommandLinks } from '@/components/app/command/CommandCenter'
import { storeFetch } from '../api'
import { useLoad } from '../useLoad'
import { ErrorState, Loading, NoStore } from '../bits'
import { DpPage, EMBEDDED_AGENT } from './frame'

export const EMBEDDED_LINKS: CommandLinks = { library: '/shopify/agents', newAgent: '/shopify/agents/new', agent: EMBEDDED_AGENT, proofLog: '/shopify/activity' }

type Response = Data & { details: CommandDetails }

export function EmbeddedCommandCenter() {
  const { data, error, loading, reload } = useLoad(() => storeFetch<Response>('/api/app/command-center?workspace=store&details=1'), 'command-center')
  if (loading && !data) return <DpPage><h1 className="sr-only">Command center</h1><Loading label="Loading your command center" rows={4} /></DpPage>
  if (error && !data) return <DpPage><h1 style={{ margin: 0, fontSize: 30, fontWeight: 800 }}>Command center</h1>{error.status === 404 || error.code === 'not_installed' ? <NoStore /> : <ErrorState error={error} onRetry={reload} />}</DpPage>
  if (!data) return null
  const d = data.details
  return (
    <DpPage>
      <CommandCenter data={data} stats={d.stats} workspaceName={d.workspaceName} now={d.now} timeZone={d.timeZone} stopped={d.stopped}
        links={EMBEDDED_LINKS} onRefresh={() => void reload()} teamChat={false} />
    </DpPage>
  )
}
