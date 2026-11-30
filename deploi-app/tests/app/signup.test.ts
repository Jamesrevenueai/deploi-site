import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined, set: () => {} }), headers: async () => new Headers({ 'x-forwarded-for': `198.51.100.${Math.floor(Math.random() * 250)}` }) }))
vi.mock('next/navigation', () => ({ redirect: (url: string) => { throw new Error(`REDIRECT:${url}`) } }))
const otp = vi.hoisted(() => ({ calls: [] as { email: string; options: { emailRedirectTo: string } }[], error: null as null | { code: string } }))
vi.mock('@/lib/supabase/server', () => ({ supabaseServer: async () => ({ auth: { signInWithOtp: async (a: { email: string; options: { emailRedirectTo: string } }) => { otp.calls.push(a); return { error: otp.error } } } }) }))

const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f }
const email = () => `new.owner.${Date.now()}.${Math.floor(Math.random() * 1e6)}@example.com`

describe('self sign-up (/signup)', () => {
  afterEach(() => { otp.calls.length = 0; otp.error = null })

  it('sends the one-time link and keeps a new customer on /signup; the link lands on the callback, which sends a new account to /start', async () => {
    const { magicLink } = await import('@/app/login/actions')
    const e = email()
    await expect(magicLink(fd({ email: e, from: 'signup' }))).rejects.toThrow('REDIRECT:/signup?sent=1')
    expect(otp.calls[0].email).toBe(e)
    expect(otp.calls[0].options.emailRedirectTo).toMatch(/\/auth\/callback$/)
    const { homeFor } = await import('@/lib/session')
    expect(homeFor({ role: 'owner' as never, orgType: null, agencyId: null })).toBe('/start')
  })

  it('errors come back to the page the visitor used; sign-in is unchanged', async () => {
    const { magicLink } = await import('@/app/login/actions')
    await expect(magicLink(fd({ email: '', from: 'signup' }))).rejects.toThrow('REDIRECT:/signup?error=email-required')
    otp.error = { code: 'over_email_send_rate_limit' }
    await expect(magicLink(fd({ email: email(), from: 'signup' }))).rejects.toThrow('REDIRECT:/signup?error=send-failed')
    otp.error = null
    await expect(magicLink(fd({ email: email() }))).rejects.toThrow('REDIRECT:/login?sent=1')
    await expect(magicLink(fd({ email: email(), from: 'https://evil.example' }))).rejects.toThrow('REDIRECT:/login?sent=1')
  })

  it('the sign-up page is worded for new customers and links both ways with sign-in', () => {
    const view = readFileSync('app/login/AuthView.tsx', 'utf8')
    expect(readFileSync('app/signup/page.tsx', 'utf8')).toContain('<AuthView mode="signup"')
    expect(readFileSync('app/login/page.tsx', 'utf8')).toContain('<AuthView mode="signin"')
    expect(view).toContain("'Create your free account'")
    expect(view).toContain("'Create my account'")
    expect(view).toContain('<input type="hidden" name="from" value="signup" />')
    expect(view).toMatch(/Already have an account\? <a href="\/login"/)
    expect(view).toMatch(/New to Deploi\? <a href="\/signup"/)
    expect(view).not.toMatch(/guarantee/i)
  })
})
