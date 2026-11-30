import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

// Merging to main must not replace the live app before the production gate (migrations applied, "gate ready").
const run = (env: Record<string, string>) => {
  try { execFileSync('bash', ['scripts/ignore-build.sh'], { env: { ...process.env, ...env }, stdio: 'pipe' }); return 0 } catch (e) { return (e as { status: number }).status }
}

describe('production hold (deploi-app/PRODUCTION_HOLD)', () => {
  it('Vercel runs the ignore script', () => {
    expect(JSON.parse(readFileSync('vercel.json', 'utf8')).ignoreCommand).toBe('bash scripts/ignore-build.sh')
  })

  it('while the hold file exists, production builds are skipped and previews still build', () => {
    expect(existsSync('PRODUCTION_HOLD')).toBe(true)
    expect(run({ VERCEL_ENV: 'production' })).toBe(0)
    expect(run({ VERCEL_ENV: 'preview', VERCEL_GIT_PREVIOUS_SHA: 'HEAD' })).toBe(1)
  })
})
