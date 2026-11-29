import { BRAND } from '../lib/brand'
import { useSeo } from '../hooks/useSeo'
import { PricingSection } from '../components/PricingSection'
import { GROWTH_ADDON, GROWTH_AUDIT, OVERAGE, STORE_LAUNCH, STORE_PLANS, OFFICE_PLANS } from '../lib/pricing'

export const PRICING_TITLE = `Pricing — ${BRAND}`
export const PRICING_DESCRIPTION = `${STORE_LAUNCH ? 'The Shopify app is free during launch.' : `Store plans ${STORE_PLANS.map(p => `${p.name} ${p.price}`).join(', ')} a month.`} Office plans ${OFFICE_PLANS.map(p => `${p.name} ${p.price}`).join(', ')} a month. ${GROWTH_AUDIT.name} ${GROWTH_AUDIT.price}; ${GROWTH_ADDON.name} add-on ${GROWTH_ADDON.price} a month. ${OVERAGE.store.text}`

/** The same pricing section as the homepage (one source: deploi-app/lib/pricing/catalog.json), with the page's h1. */
export default function Pricing() {
  useSeo({ title: PRICING_TITLE, description: PRICING_DESCRIPTION })
  return (
    <div className="dz-x pricing-page">
      <PricingSection headingLevel={1} />
    </div>
  )
}
