import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Document, type DocumentAssets } from './component.tsx'

const ASSETS: DocumentAssets = {
  scriptEntry: {
    href: '/assets/entry.js',
    importMap: { imports: { 'remix/component': '/assets/remix-component.js' } },
    preloads: ['/assets/a.js', '/assets/b.js'],
  },
  stylesheetHref: '/assets/styles.css',
}

describe('Document', () => {
  it('names the tab by the page and the app', async () => {
    let html = await renderToString(
      <Document appName="Žádosti" assets={ASSETS} title="Přihlášení">
        <main>Obsah</main>
      </Document>,
    )
    assert.match(html, /^<!DOCTYPE html><html lang="cs">|^<html lang="cs">/)
    assert.match(html, /<title>Přihlášení · Žádosti<\/title>/)
    assert.match(html, /<body class="rmxc-[^"]+"><main>Obsah<\/main><\/body>/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*-webkit-font-smoothing: antialiased/)
  })

  it('names the tab by the app alone when the page has no name', async () => {
    let html = await renderToString(<Document appName="Schůzky" assets={ASSETS} />)
    assert.match(html, /<title>Schůzky<\/title>/)
  })

  it('links the stylesheet, then the page’s own head, then the scripts', async () => {
    let html = await renderToString(
      <Document
        appName="Publikace"
        assets={ASSETS}
        head={<meta content="noindex, nofollow" name="robots" />}
      />,
    )
    let stylesheet = html.indexOf('<link rel="stylesheet" href="/assets/styles.css"')
    let robots = html.indexOf('<meta content="noindex, nofollow" name="robots"')
    let importMap = html.indexOf('type="importmap"')
    assert.ok(stylesheet !== -1 && robots > stylesheet && importMap > robots)
    assert.match(html, /<link rel="modulepreload" href="\/assets\/a\.js"/)
    assert.match(html, /<link rel="modulepreload" href="\/assets\/b\.js"/)
    assert.match(html, /<script type="module" src="\/assets\/entry\.js"><\/script>/)
  })
})
