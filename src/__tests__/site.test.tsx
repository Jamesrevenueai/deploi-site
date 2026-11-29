import { describe, expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes, PAGES, Shell } from '../App'
import { Nav, NAV_LINKS } from '../components/Nav'
import { INTEGRATIONS, LIVE_VERIFIED, shownStatus } from '../lib/site-config'
import { FOOTER_TAGLINE } from '../components/Footer'
import { env } from '../lib/env'
import { STORE_PLANS, OFFICE_PLANS } from '../lib/pricing'
import Integrations from '../pages/Integrations'
import Pricing from '../pages/Pricing'
import Security from '../pages/Security'
import Home from '../pages/Home'

/** Words that would claim results, endorsements or certifications the business does not have. */
const INVENTED = /testimonial|case stud|customers? (love|say)|trusted by|\d+% (more|less|faster)|saved \$\d|SOC 2 (certified|compliant)|ISO 27001 certified|HIPAA compliant|guarantee/i

async function renderAt(path: string) {
  const r = render(<MemoryRouter initialEntries={[path]}><Shell /></MemoryRouter>)
  await waitFor(() => expect(r.container.querySelector('main h1')).toBeTruthy())
  return r
}

describe('every page renders, with one headline and no invented claims', () => {
  for (const path of PAGES) {
    it(path, async () => {
      const { container } = await renderAt(path)
      expect(container.querySelectorAll('main h1')).toHaveLength(1)
      const text = container.textContent ?? ''
      expect(text).not.toMatch(INVENTED)
      expect(text).toContain(FOOTER_TAGLINE) // the site-wide footer is on every page
      expect(container.querySelector('nav[aria-label="Site"]')).toBeTruthy() // and the site-wide header
    })
  }
  it('an unknown page says so', async () => {
    await renderAt('/no-such-page')
    expect(screen.getAllByText(/not found|doesn.t exist|could not find/i).length).toBeGreaterThan(0)
  })
})

describe('navigation', () => {
  it('links the homepage sections, log in to the app, and the trial to sign-up', () => {
    render(<MemoryRouter><Nav /></MemoryRouter>)
    expect(NAV_LINKS.map(l => [l.to, l.label])).toEqual([['/#crew', 'Agents'], ['/#how', 'How it works'], ['/#office', 'Office'], ['/#pricing', 'Pricing'], ['/#faq', 'FAQ'], ['/aeo', 'Free AEO check']])
    for (const l of NAV_LINKS) expect(screen.getByRole('link', { name: l.label })).toHaveAttribute('href', l.to)
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', `${env.appUrl}/login`)
    expect(screen.getByRole('link', { name: 'Get started free' })).toHaveAttribute('href', '/signup')
    for (const p of ['/signup', '/']) expect(PAGES).toContain(p)
  })
})

describe('core message', () => {
  it('leads the home page', () => {
    const { container } = render(<MemoryRouter><Home /></MemoryRouter>)
    expect(container.querySelector('h1')!.textContent).toBe('Your store,run by a teamof AI agents.')
    expect(container.querySelector('#crew')).toBeTruthy()
    expect(container.querySelector('#office')).toBeTruthy()
  })
})

describe('integrations honesty rule', () => {
  it('no integration is shown as Available unless it is live-verified (none are today)', () => {
    expect(LIVE_VERIFIED).toEqual([])
    for (const i of INTEGRATIONS) if (!LIVE_VERIFIED.includes(i.key)) expect(shownStatus(i)).not.toBe('available')
    // even an entry that claims Available is shown as Pilot until it is live-verified
    expect(shownStatus({ key: 'made_up', status: 'available' })).toBe('pilot')
    const { container } = render(<MemoryRouter><Integrations /></MemoryRouter>)
    expect(container.querySelectorAll('[data-status="available"]')).toHaveLength(LIVE_VERIFIED.length)
  })
  it('marks the pilot and planned integrations as the brief states', () => {
    const by = (s: string) => INTEGRATIONS.filter(i => shownStatus(i) === s).map(i => i.name)
    expect(by('pilot')).toEqual(['Shopify', 'WooCommerce', 'Deploi Email', 'HubSpot', 'Google Calendar', 'QuickBooks'])
    for (const n of ['Outlook', 'Gmail', 'Pipedrive', 'Salesforce', 'Xero', 'Slack']) expect(by('planned')).toContain(n)
    const { container } = render(<MemoryRouter><Integrations /></MemoryRouter>)
    for (const i of INTEGRATIONS) {
      const row = container.querySelector<HTMLElement>(`[data-integration="${i.key}"]`)!
      expect(within(row).getByText(shownStatus(i) === 'pilot' ? 'Pilot' : 'Planned')).toBeInTheDocument()
    }
  })
})

describe('pricing page', () => {
  it('shows the same catalog plans as the homepage, with its own h1', () => {
    const { container } = render(<MemoryRouter><Pricing /></MemoryRouter>)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(Array.from(container.querySelectorAll('[data-testid="plan-price"]')).map(e => e.textContent)).toEqual(STORE_PLANS.map(p => p.price))
    expect(OFFICE_PLANS).toHaveLength(3)
    expect(container.textContent).not.toMatch(/Pilot pricing/)
  })
})

describe('security', () => {
  it('claims no certification', () => {
    const { container } = render(<MemoryRouter><Security /></MemoryRouter>)
    expect(screen.getByTestId('no-certifications')).toHaveTextContent(/holds no security certifications/)
    expect(container.textContent).not.toMatch(/\b(certified|compliant)\b/i)
  })
})

describe('signup', () => {
  it('links to the app', async () => {
    render(<MemoryRouter initialEntries={['/signup']}><AppRoutes /></MemoryRouter>)
    await waitFor(() => expect(screen.getByTestId('app-signin')).toBeInTheDocument())
    expect(screen.getByTestId('app-signin').getAttribute('href')).toMatch(/^https?:\/\/.+\/login$/)
  })
})
