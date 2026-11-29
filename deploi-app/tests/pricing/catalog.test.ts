/**
 * One price catalog (founder decision 4, 2026-11-29): lib/pricing/catalog.json is the single source for the app's
 * plan pages, the billing code and getdeploi.com/pricing (src/lib/pricing.ts imports the same file).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { CATALOG, STORE_PLANS, OFFICE_PLANS } from '../../lib/pricing'
import { REGULATED } from '../../lib/compliance/industry'

describe('the one catalog', () => {
  it('Store $79 / $199 / $499, free during launch; Office Solo / Team / Business unchanged', () => {
    expect(STORE_PLANS.map(p => [p.key, p.monthlyCents])).toEqual([['starter', 7900], ['growth', 19900], ['pro', 49900]])
    expect(CATALOG.store.launch).toMatchObject({ free: true, label: 'Free during launch' })
    expect(OFFICE_PLANS.map(p => [p.key, p.monthlyCents])).toEqual([['solo', 14900], ['team', 34900], ['business', 79900]])
  })

  it('Growth is an add-on (no standalone $99/$249/$499 tiers) and the $149 audit carries its terms', () => {
    expect(CATALOG.growth.addOn).toMatchObject({ key: 'growth_employee', monthlyCents: 14900, worksWith: ['store', 'office'], status: 'in_development' })
    expect(CATALOG.growth.addOn.delivery).toBe('Hand-delivered by our team while the Growth employee is in development.')
    expect(CATALOG.growth.audit).toMatchObject({ priceCents: 14900, deliveryDays: 7, creditDays: 60 })
    expect([...CATALOG.growth.audit.excludedIndustries].sort()).toEqual([...REGULATED].sort())
    const json = readFileSync('lib/pricing/catalog.json', 'utf8')
    for (const cents of [9900, 24900]) expect(json).not.toContain(`"monthlyCents": ${cents}`)
  })

  it('no ranking, lead or revenue guarantee anywhere in the catalog copy', () => {
    const json = readFileSync('lib/pricing/catalog.json', 'utf8')
    expect(json).not.toMatch(/guarantee|#1|first page|more leads|double your/i)
    expect(CATALOG.growth.addOn.promise).toMatch(/don't promise rankings, leads or revenue/)
  })

  it('the website reads the same file', () => {
    expect(readFileSync('../src/lib/pricing.ts', 'utf8')).toMatch(/import raw from '\.\.\/\.\.\/deploi-app\/lib\/pricing\/catalog\.json'/)
  })
})
