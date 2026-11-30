import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { BrandHeader } from '@/components/dp/bits'

// Pages outside the app shell are where people arrive from getdeploi.com: they must look like the site
// (the indigo node logo and deploi.ai wordmark) and lead back to it. The old white `.wordmark` text is
// made for the dark shell and is invisible on these light pages.
const STANDALONE = ['app/login/page.tsx', 'app/start/page.tsx', 'app/invite/[token]/page.tsx', 'app/undo/[token]/page.tsx', 'app/crew/done/[token]/page.tsx']

describe('brand continuity with getdeploi.com', () => {
  it('the brand header is the site logo and wordmark, linking to the site', () => {
    const html = renderToStaticMarkup(<BrandHeader siteUrl="https://getdeploi.com" />)
    expect(html).toContain('href="https://getdeploi.com"')
    expect(html).toContain('#4F46E5')
    expect(html).toMatch(/deploi.*\.ai/)
  })

  it.each(STANDALONE)('%s uses the brand header, not the shell wordmark', f => {
    const src = readFileSync(f, 'utf8')
    expect(src).toContain('<BrandHeader siteUrl={env.siteUrl} />')
    expect(src).not.toMatch(/className="wordmark/)
  })

  it('sign-in leads back to the site and tells new visitors how to start', () => {
    const src = readFileSync('app/login/page.tsx', 'utf8')
    expect(src).toContain('data-testid="back-to-site"')
    expect(src).toMatch(/New to Deploi\? Enter your email above to create your account\. Store agents are free during launch\./)
    expect(src).not.toMatch(/guarantee/i)
  })
})
