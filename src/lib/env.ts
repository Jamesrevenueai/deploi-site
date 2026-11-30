/** All public config comes from Vite env vars. Nothing personal is hardcoded. */
function read(key: string): string {
  const v = (import.meta.env as Record<string, string | undefined>)[key]
  return typeof v === 'string' ? v.trim() : ''
}

export const env = {
  /** Base URL of deploi-app, e.g. https://app.getdeploi.com (no trailing slash). */
  appApiUrl: read('VITE_APP_API_URL').replace(/\/+$/, ''),
  /** Formspree endpoint, used only when VITE_APP_API_URL is empty. */
  formspreeEndpoint: read('VITE_FORMSPREE_ENDPOINT'),
  /** Where Signup and Sign in send people: the Deploi app (VITE_APP_URL, else VITE_APP_API_URL). */
  appUrl: (read('VITE_APP_URL') || read('VITE_APP_API_URL') || 'https://app.getdeploi.com').replace(/\/+$/, ''),
  /** The service-business sign-up page and form (/service-businesses). Off unless VITE_OFFICE_SIGNUP=on. */
  officeSignup: read('VITE_OFFICE_SIGNUP').toLowerCase() === 'on',
  /** On once the app with self sign-up (/start) is live in production (after the gate). Off: /signup offers the pilot. */
  selfServeSignup: read('VITE_SELF_SERVE_SIGNUP').toLowerCase() === 'on',
  /** The Stripe Payment Link for the $149 Growth Audit (https://buy.stripe.com/...). Empty: the page takes the request and we email the link. */
  growthAuditPaymentLink: /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_-]+$/.test(read('VITE_GROWTH_AUDIT_PAYMENT_LINK')) ? read('VITE_GROWTH_AUDIT_PAYMENT_LINK') : '',
}
