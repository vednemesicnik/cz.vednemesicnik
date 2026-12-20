import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createZadosti } from './zadosti.server.ts'

const STATIC_DIR = fileURLToPath(new URL('../static', import.meta.url))

/** Runs `check` against the app on a database in memory, closing it whatever happens. */
async function withApp(check: (fetch: (path: string) => Promise<Response>) => Promise<void>) {
  let app = await createZadosti({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' })
  try {
    await check((path) => app.fetch(new Request(new URL(path, 'http://localhost'))))
  } finally {
    await app.close()
  }
}

describe('the manual', () => {
  it('answers /manual and /manual/ to a visitor who is not signed in, with no cookie', async () => {
    await withApp(async (fetch) => {
      for (let path of ['/manual', '/manual/']) {
        let response = await fetch(path)
        assert.equal(response.status, 200, path)
        assert.match(response.headers.get('Content-Type') ?? '', /^text\/html/, path)
        assert.equal(response.headers.get('Set-Cookie'), null, path)
        assert.match(await response.text(), /Manuál k&nbsp;žádostem o&nbsp;účet/, path)
      }
      let stylesheet = await fetch('/manual/ui/manual/manual.css')
      assert.equal(stylesheet.status, 200)
      assert.equal(stylesheet.headers.get('Set-Cookie'), null)
    })
  })

  it('serves every screenshot the page names', async () => {
    let html = readFileSync(`${STATIC_DIR}/manual/index.html`, 'utf8')
    let sources = [...html.matchAll(/src="(\/manual\/[^"]+)"/g)].map((match) => match[1] ?? '')
    assert.ok(sources.length > 0)
    await withApp(async (fetch) => {
      for (let source of sources) {
        assert.ok(existsSync(`${STATIC_DIR}${source}`), source)
        let response = await fetch(source)
        assert.equal(response.status, 200, source)
        assert.equal(response.headers.get('Content-Type'), 'image/webp', source)
      }
    })
  })
})
