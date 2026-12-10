'use client'
/**
 * Shared bits of the embedded Shopify app's redesigned screens (Command center, Agent library, agent dashboard): the
 * Indigo design's page frame (the web app's AppShell main column without its sidebar: Shopify's own left menu, App
 * Bridge <s-app-nav>, takes its place) and the links into embedded pages.
 */
import type { ReactNode } from 'react'
import { css } from '@/components/dp/css'

/** Embedded agent pages use the engine agent's uuid; the /api/app endpoints use its TeamAgent id (store:<uuid>). */
export const teamId = (engineId: string) => `store:${engineId}`
export const engineIdOf = (teamAgentId: string) => teamAgentId.replace(/^store:/, '')
export const EMBEDDED_AGENT = (teamAgentId: string) => `/shopify/agents/${encodeURIComponent(engineIdOf(teamAgentId))}`

export function DpPage({ children, testid, gap = 28 }: { children: ReactNode; testid?: string; gap?: number }) {
  return (
    <div className="dp-app" data-testid={testid} style={css(`font-family: 'Plus Jakarta Sans', system-ui, sans-serif; color: #1E1B4B; background: #FFFFFF; display: flex; flex-direction: column; gap: ${gap}px; min-width: 0;`)}>
      {children}
    </div>
  )
}
