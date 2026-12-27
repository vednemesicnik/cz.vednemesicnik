import { fileURLToPath } from 'node:url'
import { after, before, describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { type Assets, createAppAssets } from './assets.server.ts'

/* An app's folder with a browser floor and nothing else. */
const FIXTURE_ROOT = fileURLToPath(new URL('./fixtures/app-root', import.meta.url))

let assets: Assets

function fetchAsset(path: string) {
  return assets.server.fetch(new Request(new URL(path, 'http://localhost')))
}

function tokensHref() {
  return assets.server.getHref('../../../ui/public/tokens.css')
}

describe('createAppAssets', () => {
  before(async () => {
    assets = await createAppAssets({
      environment: { NODE_ENV: 'test' },
      rootDir: FIXTURE_ROOT,
    })
  })

  after(async () => {
    await assets.close()
  })

  it('serves the UI package’s stylesheet, with the tokens and without the components', async () => {
    assert.match(assets.stylesheetHref, /^\/assets\/ui\/public\/styles\b/)

    let response = await fetchAsset(assets.stylesheetHref)
    let stylesheet = (await response?.text()) ?? ''

    assert.equal(response?.status, 200)
    assert.match(response?.headers.get('Content-Type') ?? '', /text\/css/)
    assert.match(stylesheet, /@import "\/assets\/ui\/public\/tokens\b/)
    assert.doesNotMatch(stylesheet, /components/)
    assert.match(stylesheet, /\.vdm-sr-only\s*\{/)
    assert.match(stylesheet, /@media \(forced-colors:\s*active\)/)
  })

  it('keeps the light-dark() roles and the light dark scheme for the browser floor', async () => {
    let tokens = await (await fetchAsset(await tokensHref()))?.text()

    /* Lowered into `--lightningcss-light`/`-dark` toggles, a role would resolve once on `:root`. */
    assert.match(tokens ?? '', /--bg-primary:\s*light-dark\(/)
    assert.doesNotMatch(tokens ?? '', /--lightningcss-/)
    assert.match(tokens ?? '', /color-scheme:\s*light dark/)
  })

  it('carries the admin page width the layout caps the page at', async () => {
    let tokens = await (await fetchAsset(await tokensHref()))?.text()

    /* Without it `var()` falls back to nothing and the page stretches across the window. */
    assert.match(tokens ?? '', /--admin-page-max-width:\s*960px/)
  })

  it('serves the font the stylesheet points at and the share image', async () => {
    let tokens = (await (await fetchAsset(await tokensHref()))?.text()) ?? ''
    let fontHref = /url\("?(\/assets\/ui\/ds\/fonts\/InterVariable\.[^")]*woff2)"?\)/.exec(
      tokens,
    )?.[1]
    assert.ok(fontHref, 'the stylesheet points at the font in ds/fonts/')
    let font = await fetchAsset(fontHref)
    let shareImage = await fetchAsset(assets.shareImageHref)

    assert.equal(font?.status, 200)
    assert.equal(shareImage?.status, 200)
  })

  it('serves the browser entry of the UI package to every app', async () => {
    assert.match(assets.scriptEntry.href, /^\/assets\/ui\/public\/entry\b/)

    let response = await fetchAsset(assets.scriptEntry.href)

    assert.equal(response?.status, 200)
  })

  it('serves an island of the UI package', async () => {
    let response = await fetchAsset('/assets/ui/public/copy-button/component.tsx')

    assert.equal(response?.status, 200)
  })

  it('refuses the rest of the UI package', async () => {
    for (let path of [
      '/assets/ui/package.json',
      '/assets/ui/ds/README.md',
      '/assets/ui/ds/tokens.json',
      '/assets/ui/ds/components/bundle.css',
      '/assets/ui/avatar/component.tsx',
      '/assets/ui/public/typography.test.ts',
    ]) {
      let response = await fetchAsset(path)
      assert.notEqual(response?.status, 200, path)
    }
  })
})
