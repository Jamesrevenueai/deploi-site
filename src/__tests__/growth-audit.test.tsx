import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import GrowthAudit from '../pages/GrowthAudit'
import { auditPayload, auditPaymentLink, normalizeWebsite, submitAuditRequest, NOT_AVAILABLE_TEXT, type AuditPayload } from '../lib/audit'

const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f }
const ok = { business: 'Lakeside Bikes', website_url: 'lakeside-bikes.example', industry: 'retail', email: 'sam@lakeside-bikes.example', website: '' }

describe('Growth Audit request (getdeploi.com/growth-audit)', () => {
  it('the payload: website normalised, required fields, regulated industries excluded before anything is sent', () => {
    expect(normalizeWebsite('www.example.com/')).toBe('https://www.example.com/')
    expect(normalizeWebsite('nope')).toBeNull()
    expect(auditPayload(fd(ok))).toMatchObject({ business: 'Lakeside Bikes', website_url: 'https://lakeside-bikes.example', industry: 'retail', email: 'sam@lakeside-bikes.example' })
    expect(auditPayload(fd({ ...ok, business: '' }))).toEqual({ error: 'Please enter your business name.' })
    expect(auditPayload(fd({ ...ok, website_url: '' }))).toMatchObject({ error: expect.stringMatching(/website/) })
    expect(auditPayload(fd({ ...ok, industry: '' }))).toMatchObject({ error: expect.stringMatching(/industry/) })
    for (const industry of ['healthcare', 'legal', 'financial']) expect(auditPayload(fd({ ...ok, industry }))).toEqual({ excluded: true })
  })

  it('the payment link is used only when it is a Stripe link', () => {
    expect(auditPaymentLink({ auditPaymentLink: '' })).toBe('')
    expect(auditPaymentLink({ auditPaymentLink: 'https://evil.example/pay' })).toBe('')
    expect(auditPaymentLink({ auditPaymentLink: 'https://buy.stripe.com/test_abc' })).toBe('https://buy.stripe.com/test_abc')
  })

  it('submit: posts to the app; a 422 becomes the polite not-available text', async () => {
    const f = vi.fn(async () => new Response('{"ok":true}', { status: 200 }))
    await expect(submitAuditRequest(auditPayload(fd(ok)) as AuditPayload, { fetchImpl: f as never, url: 'https://app.example/api/public/audit-request' })).resolves.toEqual({ ok: true })
    expect(f).toHaveBeenCalledWith('https://app.example/api/public/audit-request', expect.objectContaining({ method: 'POST' }))
    const refused = vi.fn(async () => new Response('{"ok":false}', { status: 422 }))
    await expect(submitAuditRequest(auditPayload(fd(ok)) as AuditPayload, { fetchImpl: refused as never, url: 'https://app.example/x' })).rejects.toThrow(NOT_AVAILABLE_TEXT)
  })

  it('the page: terms with no guarantees; choosing healthcare shows "not available yet" and sends nothing', async () => {
    const spy = vi.spyOn(globalThis, 'fetch')
    render(<MemoryRouter><GrowthAudit /></MemoryRouter>)
    const terms = screen.getByTestId('audit-terms').textContent ?? ''
    expect(terms).toMatch(/within 7 days/)
    expect(terms).toMatch(/refund the full \$149/)
    expect(terms).toMatch(/credited to your first invoice/)
    expect(terms).toMatch(/don't promise rankings, leads or revenue/)
    fireEvent.change(screen.getByLabelText('Business name'), { target: { value: 'Maple Dental' } })
    fireEvent.change(screen.getByLabelText('Website'), { target: { value: 'mapledental.example' } })
    fireEvent.change(screen.getByLabelText('Industry'), { target: { value: 'healthcare' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@mapledental.example' } })
    fireEvent.click(screen.getByRole('button', { name: 'Request my $149 audit' }))
    await waitFor(() => expect(screen.getByTestId('audit-not-available').textContent).toMatch(/aren't available yet for healthcare, legal or financial/))
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })
})
