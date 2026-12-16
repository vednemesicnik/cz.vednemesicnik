import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createTestApp } from '../test-app.server.ts'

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

  it('serves nothing outside the manual', async () => {
    let app = await createTestApp()
    try {
      let response = await app.browser().get('/manual/../package.json')
      assert.notEqual(response.status, 200)
    } finally {
      await app.close()
    }
  })
})
