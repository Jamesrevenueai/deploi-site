import { AgentDetailScreen } from '@/components/store/AgentDetail'
import { requireEmbeddedFeature } from '@/lib/shopify/embedded'

export const metadata = { title: 'Agent authorization' }

/** The agent's authorization and safety (grant, edit, pause, revoke, runs and changes), linked from its dashboard. */
export default async function ShopifyAgentSettingsPage({ params }: { params: Promise<{ id: string }> }) {
  requireEmbeddedFeature('agents')
  const { id } = await params
  return <AgentDetailScreen id={id} />
}
