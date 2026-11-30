import { realpath } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

describe('the shared UI package', () => {
  /*
   * One version is not enough: pnpm links a second store directory when the package's peers
   * differ. The package's components would then load another `remix`, and `CsrfField` would read
   * the async context of a copy the app's middleware never filled.
   */
  it('runs on the same copy of remix as the app', async () => {
    let fromApp = await realpath(fileURLToPath(new URL('../node_modules/remix', import.meta.url)))
    let fromPackage = await realpath(
      fileURLToPath(new URL('../../../packages/ui/node_modules/remix', import.meta.url)),
    )

    assert.equal(fromPackage, fromApp)
  })
})
