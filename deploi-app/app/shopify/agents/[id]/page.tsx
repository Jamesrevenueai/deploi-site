import { EmbeddedAgentDashboard } from '@/components/store/embedded/AgentDashboard'
import { requireEmbeddedFeature } from '@/lib/shopify/embedded'

export const metadata = { title: 'Agent' }

export default async function ShopifyAgentPage({ params }: { params: Promise<{ id: string }> }) {
  requireEmbeddedFeature('agents')
  const { id } = await params
  return <EmbeddedAgentDashboard id={id} />
}
