import { EmbeddedCommandCenter } from '@/components/store/embedded/CommandCenter'
import { requireEmbeddedFeature } from '@/lib/shopify/embedded'

export const metadata = { title: 'Command center' }

export default function ShopifyOverviewPage() {
  requireEmbeddedFeature('overview')
  return <EmbeddedCommandCenter />
}
