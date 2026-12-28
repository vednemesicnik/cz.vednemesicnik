import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { serveManual } from './serve-manual.server.ts'

describe('serveManual', () => {
  it('serves the manual and nothing beside it in its folder', async () => {
    let root = mkdtempSync(join(tmpdir(), 'manual-'))
    try {
      mkdirSync(join(root, 'manual'))
      writeFileSync(join(root, 'manual', 'index.html'), '<p>manuál</p>')
      writeFileSync(join(root, 'other.txt'), 'not the manual')
      let router = createRouter({
        middleware: [serveManual(root), () => new Response('router', { status: 404 })],
      })

      let manual = await router.fetch('http://localhost/manual/')
      assert.equal(manual.status, 200)
      assert.equal(manual.headers.get('Cache-Control'), 'public, max-age=3600')
      assert.equal(manual.headers.get('X-Robots-Tag'), 'noindex')

      let other = await router.fetch('http://localhost/other.txt')
      assert.equal(other.status, 404)
      assert.equal(other.headers.get('X-Robots-Tag'), null)
      assert.equal(await other.text(), 'router')
    } finally {
      rmSync(root, { force: true, recursive: true })
    }
  })

  it('keeps an answer without a body, an unchanged one and a part of one as they are, with the header on each', async () => {
    let root = mkdtempSync(join(tmpdir(), 'manual-'))
    try {
      mkdirSync(join(root, 'manual'))
      writeFileSync(join(root, 'manual', 'board.webp'), '0123456789')
      let router = createRouter({ middleware: [serveManual(root)] })
      let address = 'http://localhost/manual/board.webp'

      let head = await router.fetch(address, { method: 'HEAD' })
      assert.equal(head.status, 200)
      assert.equal(head.headers.get('Content-Length'), '10')
      assert.equal(head.headers.get('X-Robots-Tag'), 'noindex')
      assert.equal(await head.text(), '')

      let tag = head.headers.get('ETag')
      assert.ok(tag)
      let unchanged = await router.fetch(address, { headers: { 'If-None-Match': tag } })
      assert.equal(unchanged.status, 304)
      assert.equal(unchanged.headers.get('X-Robots-Tag'), 'noindex')

      let part = await router.fetch(address, { headers: { Range: 'bytes=2-4' } })
      assert.equal(part.status, 206)
      assert.equal(part.headers.get('Content-Range'), 'bytes 2-4/10')
      assert.equal(part.headers.get('X-Robots-Tag'), 'noindex')
      assert.equal(await part.text(), '234')
    } finally {
      rmSync(root, { force: true, recursive: true })
    }
  })

  it('serves the shared stylesheet with the tokens and fonts it pulls in, and nothing else of the UI package', async () => {
    let root = mkdtempSync(join(tmpdir(), 'manual-'))
    try {
      let router = createRouter({
        middleware: [serveManual(root), () => new Response('router', { status: 404 })],
      })

      let stylesheet = await router.fetch('http://localhost/manual/ui/manual/manual.css')
      assert.equal(stylesheet.status, 200)
      assert.match(stylesheet.headers.get('Content-Type') ?? '', /^text\/css/)
      assert.equal(stylesheet.headers.get('Cache-Control'), 'public, max-age=3600')
      assert.equal(stylesheet.headers.get('X-Robots-Tag'), 'noindex')
      assert.match(await stylesheet.text(), /@import '\.\.\/public\/tokens\.css'/)

      let tokens = await router.fetch('http://localhost/manual/ui/public/tokens.css')
      assert.equal(tokens.status, 200)
      let fonts = [...(await tokens.text()).matchAll(/url\('\.\.\/(ds\/fonts\/[^']+)'\)/g)]
      assert.equal(fonts.length, 2)
      for (let [, font] of fonts) {
        let response = await router.fetch(`http://localhost/manual/ui/${font}`)
        assert.equal(response.status, 200, font)
        assert.equal(response.headers.get('Content-Type'), 'font/woff2', font)
      }

      for (let path of ['/manual/ui/package.json', '/manual/ui/public/styles.css']) {
        let other = await router.fetch(`http://localhost${path}`)
        assert.equal(await other.text(), 'router', path)
      }
    } finally {
      rmSync(root, { force: true, recursive: true })
    }
  })
})
