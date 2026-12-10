import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import GrowthAudit, { auditProblem, isExcluded, paymentUrl } from '../pages/GrowthAudit'
import { GROWTH_AUDIT } from '../lib/pricing'
import { env } from '../lib/env'

const ok = { business: 'Cool Air HVAC', website: 'coolair.example', industry: 'home_services', industryOther: '', email: 'pat@coolair.example' }

describe('$149 Growth Audit page', () => {
  it('states the price, the honest delivery terms and the exclusions; makes no promises', () => {
    const { container } = render(<MemoryRouter><GrowthAudit /></MemoryRouter>)
    const text = container.textContent ?? ''
    expect(GROWTH_AUDIT.price).toBe('$149')
    expect(text).toContain('$149')
    expect(text).toContain('Hand-delivered by our team while the Growth employee is in development.')
    expect(text).toContain(`within ${GROWTH_AUDIT.deliveryDays} days`)
    expect(text).toContain('Full refund if it is not delivered within 7 days of payment.')
    expect(text).toContain(`within ${GROWTH_AUDIT.creditDays} days`)
    expect(text).toMatch(/not a ranking/)
    expect(text).toMatch(/Not available yet for healthcare, legal or financial businesses/)
    expect(text).not.toMatch(/guarantee|testimonial|trusted by|\d+% (more|less|faster)|24\/7|HIPAA/i)
    expect(screen.getByRole('form', { name: 'Growth Audit request' })).toBeTruthy()
  })

  it('validates the four fields', () => {
    expect(auditProblem(ok)).toBeNull()
    expect(auditProblem({ ...ok, business: ' ' })).toMatch(/business name/)
    expect(auditProblem({ ...ok, website: 'not a site' })).toMatch(/website/)
    expect(auditProblem({ ...ok, industry: '' })).toMatch(/industry/)
    expect(auditProblem({ ...ok, email: 'nope' })).toMatch(/email/)
  })

  it('healthcare, legal and financial businesses are told politely it is not available yet; nothing is sent or charged', () => {
    for (const r of [{ industry: 'healthcare', industryOther: '' }, { industry: 'legal', industryOther: '' }, { industry: 'financial', industryOther: '' }, { industry: 'other', industryOther: 'ABA therapy clinic' }, { industry: 'home_services', industryOther: 'and a dental office' }])
      expect([r, isExcluded(r)]).toEqual([r, true])
    expect(isExcluded({ industry: 'home_services', industryOther: '' })).toBe(false)
    render(<MemoryRouter><GrowthAudit /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Business name'), { target: { value: 'Smile Dental' } })
    fireEvent.change(screen.getByLabelText('Website'), { target: { value: 'smile.example' } })
    fireEvent.change(screen.getByLabelText('Industry'), { target: { value: 'healthcare' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'dr@smile.example' } })
    fireEvent.submit(screen.getByRole('form', { name: 'Growth Audit request' }))
    expect(screen.getByTestId('audit-excluded').textContent).toMatch(/Not available yet for your industry.*Nothing was charged and nothing was sent/s)
  })

  it('payment goes to the Stripe Payment Link with the email prefilled; until the link is set there is none', () => {
    expect(env.growthAuditPaymentLink).toBe('')
    expect(paymentUrl('https://buy.stripe.com/test_abc', ' pat@coolair.example ')).toBe('https://buy.stripe.com/test_abc?prefilled_email=pat%40coolair.example')
  })
})
