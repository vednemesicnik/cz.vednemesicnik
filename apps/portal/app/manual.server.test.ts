import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { startTestApp } from './test-app.server.ts'

const STATIC_DIR = fileURLToPath(new URL('../static', import.meta.url))

describe('the manual', () => {
  it('answers /manual and /manual/ to a visitor who is not signed in, with no cookie', async () => {
    let test = await startTestApp('manual')
    try {
      for (let path of ['/manual', '/manual/']) {
        let response = await test.browser().get(path)
        assert.equal(response.status, 200, path)
        assert.match(response.headers.get('Content-Type') ?? '', /^text\/html/, path)
        assert.equal(response.headers.get('Cache-Control'), 'public, max-age=3600', path)
        assert.equal(response.headers.get('Set-Cookie'), null, path)
        assert.match(await response.text(), /Manuál Portálu/, path)
      }
      let stylesheet = await test.browser().get('/manual/ui/manual/manual.css')
      assert.equal(stylesheet.status, 200)
      assert.equal(stylesheet.headers.get('Set-Cookie'), null)
    } finally {
      await test.close()
    }
  })

  it('serves every screenshot the page names', async () => {
    let html = readFileSync(`${STATIC_DIR}/manual/index.html`, 'utf8')
    let sources = [...html.matchAll(/src="(\/manual\/[^"]+)"/g)].map((match) => match[1] ?? '')
    assert.ok(sources.length > 0)
    let test = await startTestApp('manual-images')
    try {
      for (let source of sources) {
        assert.ok(existsSync(`${STATIC_DIR}${source}`), source)
        let response = await test.browser().get(source)
        assert.equal(response.status, 200, source)
        assert.equal(response.headers.get('Content-Type'), 'image/webp', source)
      }
    } finally {
      await test.close()
    }
  })

  it('serves nothing outside the manual to a visitor who is not signed in', async () => {
    let test = await startTestApp('manual-outside')
    try {
      for (let path of [
        '/manual/%2e%2e/package.json',
        '/manual/..%2fpackage.json',
        '/static/manual/index.html',
        '/package.json',
      ]) {
        let response = await test.browser().get(path)
        assert.notEqual(response.status, 200, path)
        assert.doesNotMatch(await response.text(), /"name": "portal"|Manuál Portálu/, path)
      }
    } finally {
      await test.close()
    }
  })
})
