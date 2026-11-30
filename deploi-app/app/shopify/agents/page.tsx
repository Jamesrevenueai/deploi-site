import { EmbeddedLibrary } from '@/components/store/embedded/Library'
import { requireEmbeddedFeature } from '@/lib/shopify/embedded'

export const metadata = { title: 'Agent library' }

export default function ShopifyAgentsPage() {
  requireEmbeddedFeature('agents')
  return <EmbeddedLibrary />
}
