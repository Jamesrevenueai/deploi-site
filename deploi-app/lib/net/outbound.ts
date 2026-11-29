/**
 * Outbound request boundary. Every network call the app makes to a third party goes through
 * assertApprovedHost() first, so a misconfigured URL cannot send data to an unapproved provider.
 */

/** Providers the app may talk to, by purpose. Adding a provider is a code change, not a config change. */
export const APPROVED_HOSTS: Record<'email' | 'supabase_mgmt' | 'shopify' | 'shopify_partners' | 'amazon' | 'woocommerce' | 'competitor_public' | 'stripe' | 'hubspot' | 'google_calendar' | 'quickbooks' | 'salesforce' | 'pipedrive' | 'zoho_crm' | 'buildium' | 'outlook' | 'ai', string[]> = {
  shopify: [], // <shop>.myshopify.com only, checked by suffix below
  shopify_partners: ['partners.shopify.com'], // Partner API: Shopify App Pricing subscription status
  amazon: ['api.amazon.com', 'sellingpartnerapi-na.amazon.com', 'sellingpartnerapi-eu.amazon.com', 'sellingpartnerapi-fe.amazon.com'],
  woocommerce: [], // the merchant's own https host; never a private address
  email: ['api.resend.com'],
  supabase_mgmt: ['api.supabase.com'],
  stripe: ['api.stripe.com'], // subscription billing for customers not billed through Shopify (lib/billing/stripe.ts)
  // Deploi Office: HubSpot CRM API and OAuth token endpoint (the consent page app.hubspot.com is a browser redirect, never fetched)
  hubspot: ['api.hubapi.com'],
  // Deploi Office: Google OAuth token endpoint, OpenID userinfo and the Calendar API (accounts.google.com is a browser redirect)
  google_calendar: ['oauth2.googleapis.com', 'openidconnect.googleapis.com', 'www.googleapis.com'],
  // Deploi Office: Intuit OAuth token + revoke endpoints and the QuickBooks Online Accounting API (production and sandbox);
  // appcenter.intuit.com (consent) is a browser redirect, never fetched
  quickbooks: ['oauth.platform.intuit.com', 'developer.api.intuit.com', 'quickbooks.api.intuit.com', 'sandbox-quickbooks.api.intuit.com'],
  // Salesforce: the login hosts (token, revoke, userinfo); each org's own instance (<domain>.my.salesforce.com,
  // sandboxes <domain>--<box>.sandbox.my.salesforce.com) is checked by suffix below
  salesforce: ['login.salesforce.com', 'test.salesforce.com'],
  // Pipedrive: OAuth server and the API; each company's own api_domain (<company>.pipedrive.com) is checked by suffix below
  pipedrive: ['oauth.pipedrive.com', 'api.pipedrive.com'],
  // Zoho CRM: the accounts server and API domain of each data center (US, EU, India, Australia)
  zoho_crm: ['accounts.zoho.com', 'accounts.zoho.eu', 'accounts.zoho.in', 'accounts.zoho.com.au', 'www.zohoapis.com', 'www.zohoapis.eu', 'www.zohoapis.in', 'www.zohoapis.com.au'],
  // Buildium Open API: production and sandbox
  buildium: ['api.buildium.com', 'apisandbox.buildium.com'],
  // Microsoft 365 calendar and mail through Microsoft Graph, and the Microsoft identity platform token endpoint
  outlook: ['graph.microsoft.com', 'login.microsoftonline.com'],
  competitor_public: [], // a public https store the merchant chose to monitor; never a private address or an IP, and never a provider above
  // the model provider (lib/ai/gateway.ts): exactly the https host of AI_ENDPOINT, a public name, never a provider above
  ai: [],
}

export class OutboundBlocked extends Error { constructor(public host: string, public purpose: string) { super(`outbound request to ${host} is not approved for ${purpose}`); this.name = 'OutboundBlocked' } }

export function hostOf(url: string): string {
  try { return new URL(url).hostname.toLowerCase() } catch { return '' }
}

export function isPrivateHost(host: string): boolean {
  if (!host) return false
  if (host === 'localhost' || host.endsWith('.localhost') || host === '::1' || host === '[::1]') return true
  const m = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (!m) return host.endsWith('.local') || host.endsWith('.internal')
  const [a, b] = [Number(m[1]), Number(m[2])]
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

/** Throws unless `url` points at a host approved for `purpose`. Returns the host. */
export function assertApprovedHost(url: string, purpose: keyof typeof APPROVED_HOSTS): string {
  const host = hostOf(url)
  let ok: boolean
  if (purpose === 'shopify') ok = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(host) && url.startsWith('https://')
  // the merchant's own https store: a public name (never an IP literal), never a provider above; the transport also checks every resolved address
  else if (purpose === 'woocommerce') ok = url.startsWith('https://') && !isPrivateHost(host) && host.includes('.') && !/^[\d.]+$/.test(host) && !host.includes(':')
    && !/^https:\/\/[^/]*@/.test(url) && !Object.values(APPROVED_HOSTS).flat().includes(host) && !host.endsWith('.myshopify.com') && !host.endsWith('.salesforce.com') && !host.endsWith('.pipedrive.com')
  else if (purpose === 'competitor_public') ok = url.startsWith('https://') && !isPrivateHost(host) && host.includes('.') && !/^[\d.]+$/.test(host) && !host.includes(':')
    && !Object.values(APPROVED_HOSTS).flat().includes(host) && !host.endsWith('.supabase.co') && !host.endsWith('.salesforce.com') && !host.endsWith('.pipedrive.com')
  else if (purpose === 'ai') {
    // AI_PROVIDER=anthropic talks only to the Anthropic API; the http provider only to its configured AI_ENDPOINT
    const configured = (process.env.AI_PROVIDER ?? '').trim().toLowerCase() === 'anthropic' ? 'api.anthropic.com' : hostOf((process.env.AI_ENDPOINT ?? '').trim())
    ok = url.startsWith('https://') && Boolean(configured) && host === configured && !isPrivateHost(host) && host.includes('.') && !/^[\d.]+$/.test(host)
      && !Object.values(APPROVED_HOSTS).flat().includes(host)
  }
  else if (purpose === 'salesforce') ok = url.startsWith('https://') && (APPROVED_HOSTS.salesforce.includes(host) || /^[a-z0-9][a-z0-9-]{0,80}(\.sandbox)?\.my\.salesforce\.com$/.test(host))
  else if (purpose === 'pipedrive') ok = url.startsWith('https://') && (APPROVED_HOSTS.pipedrive.includes(host) || /^[a-z0-9][a-z0-9-]{0,62}\.pipedrive\.com$/.test(host))
  else ok = APPROVED_HOSTS[purpose].includes(host)
  if (!ok) throw new OutboundBlocked(host || url, purpose)
  return host
}
