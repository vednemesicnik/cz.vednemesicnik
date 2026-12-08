import { fileURLToPath } from 'node:url'
import * as assert from 'remix/assert'
import { after, before, describe, it } from 'remix/test'

import { type Assets, createAppAssets } from './assets.server.ts'

/* An app's folder with a browser floor and an entry, and nothing else. */
const FIXTURE_ROOT = fileURLToPath(new URL('./fixtures/app-root', import.meta.url))

let assets: Assets

function fetchAsset(path: string) {
  return assets.server.fetch(new Request(new URL(path, 'http://localhost')))
}

describe('createAppAssets', () => {
  before(async () => {
    assets = await createAppAssets({
      environment: { NODE_ENV: 'test' },
      rootDir: FIXTURE_ROOT,
      scriptEntry: 'app/actions/public/entry.ts',
    })
  })

  after(async () => {
    await assets.close()
  })

  it('serves the UI package’s stylesheet, with the tokens and without components.css', async () => {
    assert.match(assets.stylesheetHref, /^\/assets\/ui\/public\/styles\b/)

    let response = await fetchAsset(assets.stylesheetHref)
    let stylesheet = (await response?.text()) ?? ''

    assert.equal(response?.status, 200)
    assert.match(response?.headers.get('Content-Type') ?? '', /text\/css/)
    for (let token of ['fonts', 'colors', 'typography', 'spacing', 'semantic', 'document']) {
      assert.match(stylesheet, new RegExp(`@import "/assets/ui/ds/tokens/${token}\\b`), token)
    }
    assert.doesNotMatch(stylesheet, /components/)
    assert.match(stylesheet, /\.vdm-sr-only\s*\{/)
    assert.match(stylesheet, /@media \(forced-colors:\s*active\)/)
  })

  it('keeps the light-dark() roles and the light dark scheme for the browser floor', async () => {
    let semanticHref = await assets.server.getHref('../../../ui/ds/tokens/semantic.css')
    let colorsHref = await assets.server.getHref('../../../ui/ds/tokens/colors.css')
    let semantic = await (await fetchAsset(semanticHref))?.text()
    let colors = await (await fetchAsset(colorsHref))?.text()

    /* Lowered into `--lightningcss-light`/`-dark` toggles, a role would resolve once on `:root`. */
    assert.match(semantic ?? '', /--bg-primary:\s*light-dark\(/)
    assert.doesNotMatch(semantic ?? '', /--lightningcss-/)
    assert.match(colors ?? '', /color-scheme:\s*light dark/)
  })

  it('carries the admin page width the layout caps the page at', async () => {
    let spacingHref = await assets.server.getHref('../../../ui/ds/tokens/spacing.css')
    let spacing = await (await fetchAsset(spacingHref))?.text()

    /* Without it `var()` falls back to nothing and the page stretches across the window. */
    assert.match(spacing ?? '', /--admin-page-max-width:\s*960px/)
  })

  it('serves the font the stylesheet points at and the share image', async () => {
    let font = await fetchAsset('/assets/ui/ds/tokens/font-files/InterVariable.woff2')
    let shareImage = await fetchAsset(assets.shareImageHref)

    assert.equal(font?.status, 200)
    assert.equal(shareImage?.status, 200)
  })

  it('serves an island of the UI package', async () => {
    let response = await fetchAsset('/assets/ui/public/copy-button/component.tsx')

    assert.equal(response?.status, 200)
  })

  it('refuses the rest of the UI package', async () => {
    for (let path of [
      '/assets/ui/package.json',
      '/assets/ui/ds/README.md',
      '/assets/ui/ds/components.css',
      '/assets/ui/ds/styles.css',
      '/assets/ui/avatar/component.tsx',
      '/assets/ui/public/typography.test.ts',
    ]) {
      let response = await fetchAsset(path)
      assert.notEqual(response?.status, 200, path)
    }
  })
})
