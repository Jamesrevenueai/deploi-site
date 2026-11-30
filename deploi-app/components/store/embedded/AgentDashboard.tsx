'use client'
/**
 * One agent inside the Shopify admin (/shopify/agents/:id): the approved agent dashboard (design-ref/app-agent-dashboard.html)
 * through the web app's own component (header card with the bot, stats, "Talk to <agent>" in text or voice, standing
 * instructions, what it is allowed to do, its autonomy, the work log with proof), loaded with the App Bridge id token from
 * the /api/app/agents/:id endpoints, which answer only for this shop's agents. Pause / resume go through
 * /api/app/agents/:id/pause; the authorization itself (grant, edit, revoke, run history) stays on the agent's
 * authorization page (/shopify/agents/:id/settings), linked from the header.
 */
import Link from 'next/link'
import type { AgentDashboard as Dashboard, ChatMessage } from '@/lib/app/contract'
import { AgentDashboard } from '@/components/app/agent/AgentDashboard'
import { agentApi } from '@/components/app/agent/api'
import { css } from '@/components/dp/css'
import { storeFetch } from '../api'
import { useLoad } from '../useLoad'
import { ErrorState, Loading } from '../bits'
import type { AgentListItem, AgentsResponse } from '../types'
import { DpPage, teamId } from './frame'

type Loaded = { dashboard: Dashboard; history: ChatMessage[]; engine: AgentListItem | null }

export function EmbeddedAgentDashboard({ id }: { id: string }) {
  const tid = teamId(id)
  const { data, error, loading, reload } = useLoad<Loaded>(async () => {
    const [dashboard, chat, list] = await Promise.all([
      agentApi.dashboard(tid),
      storeFetch<{ messages: ChatMessage[] }>(`/api/app/agents/${encodeURIComponent(tid)}/chat`),
      storeFetch<AgentsResponse>('/api/store/agents').catch(() => null),
    ])
    return { dashboard, history: chat.messages, engine: list?.agents.find(a => a.id === id) ?? null }
  }, `embedded-agent:${id}`)

  if (loading && !data) return <DpPage><h1 className="sr-only">Agent</h1><Loading label="Loading the agent" rows={4} /></DpPage>
  if (error && !data) {
    const missing = error.status === 404 || error.code === 'not_found'
    return (
      <DpPage>
        <Link href="/shopify/agents" style={css('font-size: 13px; font-weight: 700; text-decoration: none; color: #4F46E5;')}>← Agent library</Link>
        <h1 style={css('margin: 0; font-size: 30px; font-weight: 800; color: #1E1B4B;')}>{missing ? 'Agent not found' : 'Agent'}</h1>
        {missing ? <p style={css('margin: 0; font-size: 15px; color: #3730A3;')}>This agent does not exist in this store, or it was removed.</p> : <ErrorState error={error} onRetry={reload} />}
      </DpPage>
    )
  }
  if (!data) return null
  const settings = `/shopify/agents/${encodeURIComponent(id)}/settings`
  const waiting = data.engine && (data.engine.status === 'draft' || data.engine.pending_version !== null)
  return (
    <DpPage>
      <AgentDashboard key={data.dashboard.agent.id + String(data.dashboard.agent.status)} initial={data.dashboard} history={data.history} tools={['Shopify']}
        links={{ back: '/shopify/agents', proofLog: '/shopify/activity' }}
        pause={async (agentId, paused) => {
          try { return { ok: true as const, dashboard: await agentApi.setPaused(agentId, paused) } } catch (e) { return { ok: false as const, message: (e as Error).message } }
        }}
        safety={<Link href={settings} data-testid="agent-authorization" style={css('align-self: flex-start; font-size: 13px; font-weight: 700; color: #4F46E5; text-decoration: none; min-height: 24px;')}>Authorization, grant and revoke →</Link>}
        notice={waiting ? (
          <p role="status" data-testid="grant-waiting" style={css('margin: 0; padding: 14px 18px; border-radius: 14px; background: #FFF1EB; color: #9A3412; font-size: 14px; font-weight: 600;')}>
            {data.engine!.status === 'draft' ? 'This agent does nothing until you read and grant its authorization.' : `Version ${data.engine!.pending_version} of its authorization waits for your grant; the current one keeps running.`}{' '}
            <Link href={`${settings}#authorize`} style={css('color: #9A3412; text-decoration: underline;')}>Review and grant</Link>
          </p>
        ) : null} />
    </DpPage>
  )
}
