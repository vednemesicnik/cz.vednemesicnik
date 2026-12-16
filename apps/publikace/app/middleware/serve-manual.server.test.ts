import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import { createTestApp } from '../test-app.server.ts'
import { serveManual } from './serve-manual.server.ts'

const STATIC_DIR = fileURLToPath(new URL('../../static', import.meta.url))

describe('the manual', () => {
  it('answers /manual and /manual/ to a visitor who is not signed in, with no cookie', async () => {
    let app = await createTestApp()
    try {
      for (let path of ['/manual', '/manual/']) {
        let response = await app.browser().get(path)
        assert.equal(response.status, 200, path)
        assert.match(response.headers.get('Content-Type') ?? '', /^text\/html/, path)
        assert.equal(response.headers.get('Set-Cookie'), null, path)
        assert.match(await response.text(), /Manuál pro šéfredakci/, path)
      }
    } finally {
      await app.close()
    }
  })

  it('serves every screenshot the page names', async () => {
    let html = readFileSync(`${STATIC_DIR}/manual/index.html`, 'utf8')
    let sources = [...html.matchAll(/src="(\/manual\/[^"]+)"/g)].map((match) => match[1] ?? '')
    assert.ok(sources.length > 0)
    let app = await createTestApp()
    try {
      for (let source of sources) {
        assert.ok(existsSync(`${STATIC_DIR}${source}`), source)
        let response = await app.browser().get(source)
        assert.equal(response.status, 200, source)
        assert.equal(response.headers.get('Content-Type'), 'image/webp', source)
      }
    } finally {
      await app.close()
    }
  })

  it('serves nothing beside the manual in its folder', async () => {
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
      let other = await router.fetch('http://localhost/other.txt')
      assert.equal(other.status, 404)
      assert.equal(await other.text(), 'router')
    } finally {
      rmSync(root, { force: true, recursive: true })
    }
  })
})
