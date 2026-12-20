import { fileURLToPath } from 'node:url'
import { floorTarget } from '@vednemesicnik/server-kit/browser-target.ts'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'

import { type Assets, createAssets } from './assets.ts'

let assets: Assets

function fetchAsset(path: string) {
  return assets.server.fetch(new Request(new URL(path, 'http://localhost')))
}

/* What the shared factory serves of `packages/ui` is held by its own suite (`server-kit`). */
describe('asset server', () => {
  before(async () => {
    assets = await createAssets({ NODE_ENV: 'test' })
  })

  after(async () => {
    await assets.close()
  })

  it('serves the design system stylesheet and the runtime entry', async () => {
    assert.match(assets.stylesheetHref, /^\/assets\/ui\/public\//)

    let stylesheet = await fetchAsset(assets.stylesheetHref)
    let entry = await fetchAsset(assets.scriptEntry.href)

    assert.equal(stylesheet?.status, 200)
    assert.equal(entry?.status, 200)
  })

  it('compiles for every engine the app’s .browserslistrc promises', () => {
    let target = floorTarget(fileURLToPath(new URL('..', import.meta.url)))

    for (let name of ['chrome', 'edge', 'firefox', 'ios', 'safari', 'samsung'] as const) {
      assert.match(target[name] ?? '', /^\d+(\.\d+)*$/, name)
    }
  })

  it('refuses server modules, controllers and tests', async () => {
    for (let path of [
      '/assets/app/data/database.server.ts',
      '/assets/app/actions/form/account/controller.tsx',
      '/assets/app/data/limits.server.ts',
      '/assets/app/actions/form/account/applicant.server.tsx',
      '/assets/app/assets.test.ts',
    ]) {
      let response = await fetchAsset(path)
      assert.notEqual(response?.status, 200, path)
    }
  })
})
