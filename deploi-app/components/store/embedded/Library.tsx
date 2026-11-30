'use client'
/**
 * The Agent library inside the Shopify admin (/shopify/agents): the approved design (design-ref/app-agent-library.html)
 * with the agents that work on a live Shopify store, which are the correction-engine templates offered inside Shopify
 * (lib/shopify/embedded.ts EMBEDDED_TEMPLATES): Inventory Watcher, Supplier Chaser, Store Health Checker. Library pack
 * agents stay hidden (their live store reader is not wired). Names and descriptions come from the templates.
 *
 * The switch never invents a permission path:
 *  - ON, no agent yet       -> the existing create flow (/shopify/agents/new?template=...): its inputs, its drafts-only
 *                              authorization, and the merchant's explicit grant (POST /api/store/agents + /grant)
 *  - ON, waiting for grant  -> that agent's authorization page, where the merchant reads and grants it
 *  - ON, paused             -> resume (POST /api/app/agents/:id/pause { paused: false })
 *  - OFF                    -> pause (POST /api/app/agents/:id/pause { paused: true })
 * "Build your own agent" is the existing describe-it flow (/shopify/agents/new), which works inside Shopify.
 */
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { css } from '@/components/dp/css'
import { AGENT_CARD, AgentCard, BuildYourOwn, Filters, GRID, Header, Notice, Toggle, type Area } from '@/components/team/TeamScreen'
import { storeFetch, asApiError } from '../api'
import { useLoad } from '../useLoad'
import { ErrorState, Loading, NoStore } from '../bits'
import type { AgentListItem, AgentsResponse, AgentTemplateView } from '../types'
import { DpPage, teamId } from './frame'

/** The agent a template card stands for: an active one first, then paused, then one waiting for its first grant (newest). */
export function agentForTemplate(agents: AgentListItem[], key: string): AgentListItem | null {
  const mine = agents.filter(a => a.template_key === key && a.status !== 'deleted' && a.status !== 'revoked')
  const rank = (s: string) => (s === 'active' ? 0 : s === 'paused' ? 1 : 2)
  return [...mine].sort((a, b) => rank(a.status) - rank(b.status) || String(b.id).localeCompare(String(a.id)))[0] ?? null
}

const STATE_LINE: Record<string, string> = { draft: 'Waiting for you to grant its authorization', paused: 'Paused', active: 'On' }

export function EmbeddedLibrary() {
  const router = useRouter()
  const { data, error, loading, reload } = useLoad(() => storeFetch<AgentsResponse>('/api/store/agents'), 'embedded-library')
  const [area, setArea] = useState<Area>('All')
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null)

  if (loading && !data) return <DpPage testid="agent-library"><Header onCount={0} /><Loading label="Loading the agent library" rows={3} /></DpPage>
  if (error && !data) return <DpPage testid="agent-library"><Header onCount={0} />{error.status === 404 ? <NoStore /> : <ErrorState error={error} onRetry={reload} />}</DpPage>
  if (!data) return null

  const templates: AgentTemplateView[] = data.templates ?? []
  const cards = templates.map(t => ({ t, area: (AGENT_CARD[t.key]?.area ?? 'Store') as Exclude<Area, 'All'>, agent: agentForTemplate(data.agents, t.key) }))
  const present = [...new Set(cards.map(c => c.area))]
  const areas: Area[] = present.length > 1 ? ['All', ...present] : []
  const shown = cards.filter(c => area === 'All' || c.area === area)
  const onCount = cards.filter(c => c.agent?.status === 'active').length

  async function flip(t: AgentTemplateView, agent: AgentListItem | null, on: boolean) {
    setNotice(null)
    if (on && !agent) { router.push(`/shopify/agents/new?template=${encodeURIComponent(t.key)}`); return }
    if (on && agent && agent.status === 'draft') { router.push(`/shopify/agents/${encodeURIComponent(agent.id)}/settings#authorize`); return }
    if (!agent) return
    setBusy(t.key)
    try {
      await storeFetch(`/api/app/agents/${encodeURIComponent(teamId(agent.id))}/pause`, { method: 'POST', body: { paused: !on } })
      setNotice({ tone: 'ok', text: on ? `${agent.name} is on again, under the authorization you granted.` : `${agent.name} is paused. Nothing runs or changes until you switch it back on.` })
    } catch (e) { setNotice({ tone: 'warn', text: asApiError(e).message }) } finally { setBusy(null); await reload() }
  }

  return (
    <DpPage testid="agent-library" gap={24}>
      <Header onCount={onCount} eyebrow="Built by Deploi · agents that work on your Shopify store"
        sub="Switch an agent on and it starts working. Every agent starts at drafts only: it shows you each change and changes nothing until you approve or widen its permissions." />
      <Notice notice={notice} />
      {areas.length > 0 && <Filters area={area} setArea={setArea} areas={areas} />}
      <section aria-label="Agents" style={css(GRID)}>
        {area === 'All' && <BuildYourOwn onClick={() => router.push('/shopify/agents/new')} />}
        {shown.map(({ t, area: a, agent }) => {
          const on = agent?.status === 'active'
          return (
            <AgentCard key={t.key} name={t.name} desc={t.job} area={agent ? `${a} · ${STATE_LINE[agent.status] ?? agent.status}` : a}
              href={agent ? `/shopify/agents/${encodeURIComponent(agent.id)}` : undefined}
              testid={{ 'data-agent': t.key, 'data-enabled': String(on), 'data-state': agent?.status ?? 'none' }}
              right={<Toggle on={on} name={t.name} disabled={busy !== null} onChange={next => void flip(t, agent, next)} />} />
          )
        })}
      </section>
    </DpPage>
  )
}
