import { existsSync, readFileSync } from 'node:fs'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'

/** An app running for one test, asked as a visitor who is not signed in. */
export type VisitedApp = {
  close: () => Promise<unknown>
  get: (path: string) => Promise<Response>
}

export type ManualUnderTest = {
  /** Starts the app the suite drives. */
  start: () => Promise<VisitedApp>
  /** The app's `static/` folder, which `serveManual()` serves. */
  staticDirectory: string
  /** What the page's `<h1>` says, as its source has it. */
  title: string
}

/** Paths around the manual's folder: out of it, and to it under the name it has on the disk. */
const OUTSIDE = [
  '/manual/%2e%2e/package.json',
  '/manual/..%2fpackage.json',
  '/static/manual/index.html',
  '/package.json',
]

/**
 * The suite of an app's manual: it answers anybody, sets no cookie and stays out of the
 * search engines, its images and the places its links name are there, and nothing beside it is
 * served.
 */
export function describeManual({ start, staticDirectory, title }: ManualUnderTest): void {
  async function withApp(check: (get: VisitedApp['get']) => Promise<void>): Promise<void> {
    let app = await start()
    try {
      await check(app.get)
    } finally {
      await app.close()
    }
  }

  describe('the manual', () => {
    let html = readFileSync(`${staticDirectory}/manual/index.html`, 'utf8')

    it('answers /manual and /manual/ to a visitor who is not signed in, with no cookie', async () => {
      await withApp(async (get) => {
        for (let path of ['/manual', '/manual/']) {
          let response = await get(path)
          assert.equal(response.status, 200, path)
          assert.match(response.headers.get('Content-Type') ?? '', /^text\/html/, path)
          assert.equal(response.headers.get('Cache-Control'), 'public, max-age=3600', path)
          assert.equal(response.headers.get('Set-Cookie'), null, path)
          assert.equal(response.headers.get('X-Robots-Tag'), 'noindex', path)
          assert.ok((await response.text()).includes(`<h1>${title}</h1>`), path)
        }
        let stylesheet = await get('/manual/ui/manual/manual.css')
        assert.equal(stylesheet.status, 200)
        assert.equal(stylesheet.headers.get('Set-Cookie'), null)
      })
    })

    it('serves every screenshot the page names', async () => {
      let sources = [...html.matchAll(/(?:src|href)="(\/manual\/img\/[^"]+)"/g)].map(
        (match) => match[1] ?? '',
      )
      assert.ok(sources.length > 0)
      await withApp(async (get) => {
        for (let source of new Set(sources)) {
          assert.ok(existsSync(`${staticDirectory}${source}`), source)
          let response = await get(source)
          assert.equal(response.status, 200, source)
          assert.equal(response.headers.get('Content-Type'), 'image/webp', source)
        }
      })
    })

    it('has every place its links lead to on the page', () => {
      let ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]))
      let named = [...html.matchAll(/href="#([^"]+)"/g)].map((match) => match[1])
      assert.ok(named.length > 0)
      assert.deepEqual(
        named.filter((id) => !ids.has(id)),
        [],
      )
    })

    it('serves nothing outside the manual to a visitor who is not signed in', async () => {
      await withApp(async (get) => {
        for (let path of OUTSIDE) {
          let response = await get(path)
          assert.notEqual(response.status, 200, path)
          let body = await response.text()
          assert.ok(!body.includes('"dependencies"') && !body.includes(`<h1>${title}</h1>`), path)
        }
      })
    })
  })
}
