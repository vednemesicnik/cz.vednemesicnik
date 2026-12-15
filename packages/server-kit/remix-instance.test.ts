import { realpath } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'remix/test'

import * as assert from './assert.ts'

describe('the server kit', () => {
  /*
   * One version is not enough: pnpm links a second store directory when a package's peers
   * differ. `requestAssets()` would then read the async context of a copy the app's middleware
   * never filled. Each app holds its own `remix` to the same directory as this one.
   */
  it('runs on the same copy of remix as the UI package', async () => {
    let fromKit = await realpath(fileURLToPath(new URL('./node_modules/remix', import.meta.url)))
    let fromUi = await realpath(fileURLToPath(new URL('../ui/node_modules/remix', import.meta.url)))

    assert.equal(fromKit, fromUi)
  })
})
