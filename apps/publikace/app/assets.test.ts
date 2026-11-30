import * as assert from 'remix/assert'
import { after, before, describe, it } from 'remix/test'

import { type Assets, createAssets } from './assets.ts'

let assets: Assets

function fetchAsset(path: string) {
  return assets.server.fetch(new Request(new URL(path, 'http://localhost')))
}

describe('asset server', () => {
  before(async () => {
    assets = await createAssets({ NODE_ENV: 'test' })
  })

  after(async () => {
    await assets.close()
  })

  it('serves the design system stylesheet', async () => {
    let response = await fetchAsset(assets.stylesheetHref)

    assert.equal(response?.status, 200)
    assert.match(response?.headers.get('Content-Type') ?? '', /text\/css/)
  })

  it('keeps the light-dark() roles and the light dark scheme for the browser floor', async () => {
    let semanticHref = await assets.server.getHref('../../packages/ui/ds/tokens/semantic.css')
    let colorsHref = await assets.server.getHref('../../packages/ui/ds/tokens/colors.css')
    let semantic = await (await fetchAsset(semanticHref))?.text()
    let colors = await (await fetchAsset(colorsHref))?.text()

    /* Lowered into `--lightningcss-light`/`-dark` toggles, a role would resolve once on `:root`. */
    assert.match(semantic ?? '', /--bg-primary:\s*light-dark\(/)
    assert.doesNotMatch(semantic ?? '', /--lightningcss-/)
    assert.match(colors ?? '', /color-scheme:\s*light dark/)
  })

  it('carries the admin page width the layout caps the page at', async () => {
    let spacingHref = await assets.server.getHref('../../packages/ui/ds/tokens/spacing.css')
    let spacing = await (await fetchAsset(spacingHref))?.text()

    /* Without it `var()` falls back to nothing and the page stretches across the window. */
    assert.match(spacing ?? '', /--admin-page-max-width:\s*960px/)
  })

  it('serves the font the stylesheet points at', async () => {
    let response = await fetchAsset('/assets/ui/ds/tokens/font-files/InterVariable.woff2')

    assert.equal(response?.status, 200)
  })

  it('refuses server modules, controllers and tests', async () => {
    for (let path of [
      '/assets/app/data/database.server.ts',
      '/assets/app/actions/controller.tsx',
      '/assets/app/assets.test.ts',
    ]) {
      let response = await fetchAsset(path)
      assert.notEqual(response?.status, 200, path)
    }
  })

  it('serves an island of the shared package', async () => {
    let response = await fetchAsset('/assets/ui/public/copy-button/component.tsx')

    assert.equal(response?.status, 200)
  })

  it('refuses the rest of the shared package', async () => {
    for (let path of [
      '/assets/ui/package.json',
      '/assets/ui/ds/README.md',
      '/assets/ui/avatar/component.tsx',
      '/assets/ui/public/typography.test.ts',
    ]) {
      let response = await fetchAsset(path)
      assert.notEqual(response?.status, 200, path)
    }
  })
})
