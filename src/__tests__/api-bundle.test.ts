// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
// @ts-expect-error plain ES module script without type declarations
import { bundle, API_FUNCTIONS } from '../../scripts-for-site/build-api.mjs'

describe('api/ bundles', () => {
  it('every deployed function is the current bundle of its api-src/ source (run `npm run build:api` after a change)', async () => {
    for (const name of API_FUNCTIONS as string[]) {
      const fresh = await bundle(name, false)
      const committed = readFileSync(path.resolve(__dirname, '../../api', `${name}.js`), 'utf8')
      expect(committed === fresh, `api/${name}.js is stale`).toBe(true)
      expect(committed).not.toMatch(/from ["']\.{1,2}\//) // no local imports left for the runtime to resolve
    }
  }, 30000)
})
