import { realpath } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

describe('the shared packages', () => {
  /*
   * One version is not enough: pnpm links a second store directory when a package's peers
   * differ. The UI package's components would then load another `remix`, and `CsrfField` would
   * read the async context of a copy the app's middleware never filled; so would the server
   * kit's `requestAssets()`.
   */
  it('each runs on the same copy of remix as the app', async () => {
    let fromApp = await realpath(fileURLToPath(new URL('../node_modules/remix', import.meta.url)))

    for (let name of ['ui', 'server-kit']) {
      let fromPackage = await realpath(
        fileURLToPath(new URL(`../../../packages/${name}/node_modules/remix`, import.meta.url)),
      )
      assert.equal(fromPackage, fromApp, name)
    }
  })
})
