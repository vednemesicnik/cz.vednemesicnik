import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'

import {
  FAKTURACE_HOSTS,
  PORTAL_HOSTS,
  PUBLIKACE_HOSTS,
  SCHUZKY_HOSTS,
  UKOLY_HOSTS,
  ZADOSTI_HOSTS,
} from './app-hosts.ts'
import { createHostHandler } from './create-host-handler.ts'

const ORIGIN = 'http://web.localhost'
const UNKNOWN_ORIGIN = 'http://unknown.test'
const PUBLIKACE_ORIGIN = 'http://publikace.localhost'
const ZADOSTI_ORIGIN = 'https://zadosti.vednemesicnik.cz'
const SCHUZKY_ORIGIN = 'https://schuzky.vednemesicnik.cz'
const PORTAL_ORIGIN = 'https://portal.vednemesicnik.cz'
const UKOLY_ORIGIN = 'https://ukoly.vednemesicnik.cz'
const FAKTURACE_ORIGIN = 'https://fakturace.vednemesicnik.cz'
const LARGE_SCRIPT = `export const text = '${'a'.repeat(4096)}'\n`

let clientDirectory: string

beforeAll(async () => {
  clientDirectory = await mkdtemp(join(tmpdir(), 'host-handler-'))
  await mkdir(join(clientDirectory, 'assets'))
  await writeFile(
    join(clientDirectory, 'assets', 'entry-abc123.js'),
    LARGE_SCRIPT,
  )
  await writeFile(join(clientDirectory, 'favicon.ico'), 'icon')
})

afterAll(async () => {
  await rm(clientDirectory, { force: true, recursive: true })
})

const setUp = () => {
  const webHandler = vi.fn(
    async () =>
      new Response('web', { headers: { 'Content-Type': 'text/plain' } }),
  )
  const publikaceHandler = vi.fn(async () => new Response('publikace'))
  const zadostiHandler = vi.fn(async () => new Response('zadosti'))
  const schuzkyHandler = vi.fn(async () => new Response('schuzky'))
  const portalHandler = vi.fn(async () => new Response('portal'))
  const ukolyHandler = vi.fn(async () => new Response('ukoly'))
  const fakturaceHandler = vi.fn(async () => new Response('fakturace'))
  const log = vi.fn()
  const handler = createHostHandler({
    apps: [
      { fetch: publikaceHandler, hosts: PUBLIKACE_HOSTS },
      { fetch: zadostiHandler, hosts: ZADOSTI_HOSTS },
      { fetch: schuzkyHandler, hosts: SCHUZKY_HOSTS },
      { fetch: portalHandler, hosts: PORTAL_HOSTS },
      { fetch: ukolyHandler, hosts: UKOLY_HOSTS },
      { fetch: fakturaceHandler, hosts: FAKTURACE_HOSTS },
    ],
    clientDirectory,
    log,
    webHandler,
  })

  return {
    fakturaceHandler,
    handler,
    log,
    portalHandler,
    publikaceHandler,
    schuzkyHandler,
    ukolyHandler,
    webHandler,
    zadostiHandler,
  }
}

describe('createHostHandler', () => {
  test('serves a fingerprinted asset with a year-long immutable cache', async () => {
    const { handler, webHandler } = setUp()

    const response = await handler(
      new Request(`${ORIGIN}/assets/entry-abc123.js`),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe(
      'public, max-age=31536000, immutable',
    )
    expect(webHandler).not.toHaveBeenCalled()
  })

  test('serves the rest of the client build to revalidate', async () => {
    const { handler } = setUp()

    const response = await handler(new Request(`${ORIGIN}/favicon.ico`))

    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=0')
  })

  test('hands every other request to the web app and logs it', async () => {
    const { handler, log, webHandler } = setUp()

    const response = await handler(new Request(`${ORIGIN}/articles`))

    expect(await response.text()).toBe('web')
    expect(webHandler).toHaveBeenCalledOnce()
    expect(log).toHaveBeenCalledOnce()
    expect(log.mock.lastCall?.[0]).toMatch(/^GET \/articles 200 /)
  })

  test('answers 404 to an unknown host, files included', async () => {
    const { handler, webHandler } = setUp()

    const page = await handler(new Request(`${UNKNOWN_ORIGIN}/articles`))
    const file = await handler(
      new Request(`${UNKNOWN_ORIGIN}/assets/entry-abc123.js`),
    )

    expect(page.status).toBe(404)
    expect(file.status).toBe(404)
    expect(webHandler).not.toHaveBeenCalled()
  })

  test('hands /health to the web app on any host', async () => {
    const { handler, webHandler } = setUp()

    await handler(new Request(`${UNKNOWN_ORIGIN}/health`))

    expect(webHandler).toHaveBeenCalledOnce()
  })

  test('keeps the query, where links carry their token, out of the log', async () => {
    const { handler, log } = setUp()

    await handler(
      new Request(
        `${ORIGIN}/administration/sign-in/magic-link/verify?token=secret`,
      ),
    )

    expect(log.mock.lastCall?.[0]).not.toContain('secret')
  })

  test('does not log a static file', async () => {
    const { handler, log } = setUp()

    await handler(new Request(`${ORIGIN}/favicon.ico`))

    expect(log).not.toHaveBeenCalled()
  })

  test('hands a POST to an asset path to the web app', async () => {
    const { handler, webHandler } = setUp()

    await handler(
      new Request(`${ORIGIN}/assets/entry-abc123.js`, { method: 'POST' }),
    )

    expect(webHandler).toHaveBeenCalledOnce()
  })

  test('hands a missing asset to the web app', async () => {
    const { handler, webHandler } = setUp()

    await handler(new Request(`${ORIGIN}/assets/missing.js`))

    expect(webHandler).toHaveBeenCalledOnce()
  })

  test('compresses with Brotli when the client accepts it', async () => {
    const { handler } = setUp()

    const response = await handler(
      new Request(`${ORIGIN}/assets/entry-abc123.js`, {
        headers: { 'Accept-Encoding': 'gzip, br' },
      }),
    )

    expect(response.headers.get('Content-Encoding')).toBe('br')
    expect(response.headers.get('Vary')).toMatch(/Accept-Encoding/i)
  })

  test('adds the charset Express added to the web app’s responses', async () => {
    const { handler } = setUp()

    const response = await handler(new Request(`${ORIGIN}/articles`))

    expect(response.headers.get('Content-Type')).toBe(
      'text/plain; charset=utf-8',
    )
  })

  test('hands a request for Publikace to Publikace as it came', async () => {
    const { handler, log, publikaceHandler, webHandler } = setUp()
    const request = new Request(`${PUBLIKACE_ORIGIN}/assets/entry-abc123.js`, {
      headers: { 'Accept-Encoding': 'br' },
    })

    const response = await handler(request)

    expect(await response.text()).toBe('publikace')
    expect(response.headers.get('Content-Encoding')).toBeNull()
    expect(publikaceHandler).toHaveBeenCalledWith(request)
    expect(webHandler).not.toHaveBeenCalled()
    expect(log).not.toHaveBeenCalled()
  })

  test('hands a request for Žádosti to Žádosti alone', async () => {
    const { handler, publikaceHandler, zadostiHandler, webHandler } = setUp()
    const request = new Request(`${ZADOSTI_ORIGIN}/`)

    const response = await handler(request)

    expect(await response.text()).toBe('zadosti')
    expect(zadostiHandler).toHaveBeenCalledWith(request)
    expect(publikaceHandler).not.toHaveBeenCalled()
    expect(webHandler).not.toHaveBeenCalled()
  })

  test('hands a request for Schůzky to Schůzky alone', async () => {
    const {
      handler,
      publikaceHandler,
      schuzkyHandler,
      zadostiHandler,
      webHandler,
    } = setUp()
    const request = new Request(`${SCHUZKY_ORIGIN}/`)

    const response = await handler(request)

    expect(await response.text()).toBe('schuzky')
    expect(schuzkyHandler).toHaveBeenCalledWith(request)
    expect(publikaceHandler).not.toHaveBeenCalled()
    expect(zadostiHandler).not.toHaveBeenCalled()
    expect(webHandler).not.toHaveBeenCalled()
  })

  test('hands a request for Portál to Portál alone', async () => {
    const {
      handler,
      portalHandler,
      publikaceHandler,
      schuzkyHandler,
      zadostiHandler,
      webHandler,
    } = setUp()
    const request = new Request(`${PORTAL_ORIGIN}/`)

    const response = await handler(request)

    expect(await response.text()).toBe('portal')
    expect(portalHandler).toHaveBeenCalledWith(request)
    expect(publikaceHandler).not.toHaveBeenCalled()
    expect(zadostiHandler).not.toHaveBeenCalled()
    expect(schuzkyHandler).not.toHaveBeenCalled()
    expect(webHandler).not.toHaveBeenCalled()
  })

  test('hands a request for Úkoly to Úkoly alone', async () => {
    const {
      handler,
      portalHandler,
      publikaceHandler,
      schuzkyHandler,
      ukolyHandler,
      zadostiHandler,
      webHandler,
    } = setUp()
    const request = new Request(`${UKOLY_ORIGIN}/`)

    const response = await handler(request)

    expect(await response.text()).toBe('ukoly')
    expect(ukolyHandler).toHaveBeenCalledWith(request)
    expect(publikaceHandler).not.toHaveBeenCalled()
    expect(zadostiHandler).not.toHaveBeenCalled()
    expect(schuzkyHandler).not.toHaveBeenCalled()
    expect(portalHandler).not.toHaveBeenCalled()
    expect(webHandler).not.toHaveBeenCalled()
  })

  test('hands a request for Fakturace to Fakturace alone', async () => {
    const {
      fakturaceHandler,
      handler,
      portalHandler,
      publikaceHandler,
      schuzkyHandler,
      ukolyHandler,
      zadostiHandler,
      webHandler,
    } = setUp()
    const request = new Request(`${FAKTURACE_ORIGIN}/`)

    const response = await handler(request)

    expect(await response.text()).toBe('fakturace')
    expect(fakturaceHandler).toHaveBeenCalledWith(request)
    expect(publikaceHandler).not.toHaveBeenCalled()
    expect(zadostiHandler).not.toHaveBeenCalled()
    expect(schuzkyHandler).not.toHaveBeenCalled()
    expect(portalHandler).not.toHaveBeenCalled()
    expect(ukolyHandler).not.toHaveBeenCalled()
    expect(webHandler).not.toHaveBeenCalled()
  })

  test('keeps a request for the web away from every app', async () => {
    const {
      fakturaceHandler,
      handler,
      portalHandler,
      publikaceHandler,
      schuzkyHandler,
      ukolyHandler,
      zadostiHandler,
    } = setUp()

    const response = await handler(new Request(`${ORIGIN}/articles`))

    expect(await response.text()).toBe('web')
    expect(publikaceHandler).not.toHaveBeenCalled()
    expect(zadostiHandler).not.toHaveBeenCalled()
    expect(schuzkyHandler).not.toHaveBeenCalled()
    expect(portalHandler).not.toHaveBeenCalled()
    expect(ukolyHandler).not.toHaveBeenCalled()
    expect(fakturaceHandler).not.toHaveBeenCalled()
  })

  test.each([
    { app: 'Portál', hosts: PORTAL_HOSTS, origin: PORTAL_ORIGIN },
    { app: 'Úkoly', hosts: UKOLY_HOSTS, origin: UKOLY_ORIGIN },
    { app: 'Fakturace', hosts: FAKTURACE_HOSTS, origin: FAKTURACE_ORIGIN },
  ])(
    'answers 503 on the hosts of $app alone while the others keep serving',
    async ({ hosts, origin }) => {
      const webHandler = vi.fn(async () => new Response('web'))
      const handler = createHostHandler({
        apps: [
          {
            fetch: async () => new Response('publikace'),
            hosts: PUBLIKACE_HOSTS,
          },
          {
            fetch: async () =>
              new Response('Service Unavailable', { status: 503 }),
            hosts,
          },
        ],
        clientDirectory,
        webHandler,
      })

      const refused = await handler(new Request(`${origin}/`))
      const publikace = await handler(new Request(`${PUBLIKACE_ORIGIN}/`))
      const web = await handler(new Request(`${ORIGIN}/articles`))

      expect(refused.status).toBe(503)
      expect(await publikace.text()).toBe('publikace')
      expect(await web.text()).toBe('web')
    },
  )

  test('answers 404 to Publikace’s hosts when it is not served', async () => {
    const webHandler = vi.fn(async () => new Response('web'))
    const handler = createHostHandler({ clientDirectory, webHandler })

    const response = await handler(new Request(`${PUBLIKACE_ORIGIN}/sign-in`))

    expect(response.status).toBe(404)
    expect(webHandler).not.toHaveBeenCalled()
  })
})
