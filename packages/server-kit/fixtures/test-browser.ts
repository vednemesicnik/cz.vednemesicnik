import type { FakeAccount } from '../sign-in/fake-google.server.ts'

/*
 * The browser an app's suite drives its router with: a cookie jar, no redirect followed. Only an
 * app's suite and its harness import it, never its router.
 */

/** The fields of a form; a list is a field the form repeats. */
export type FormFields = Record<string, string | readonly string[]> | URLSearchParams

export type TestBrowserOptions = {
  /** The app's router. */
  fetch: (request: Request) => Promise<Response>
  /** Where the browser's requests come from and go to. */
  origin: string
  /** Sent with every request, such as the address a limit per IP address counts. */
  headers?: HeadersInit
  /** The sign-in page, the route that starts Google's flow, and the fake Google behind it. */
  signIn?: {
    google: { answerAs(account: FakeAccount | Error): void }
    page: string
    start: string
  }
}

export type TestBrowser = ReturnType<typeof createTestBrowser>

/**
 * A browser with a cookie jar, following no redirect.
 *
 * @param options The app's router, its origin, and how it signs in.
 * @returns The browser.
 */
export function createTestBrowser(options: TestBrowserOptions) {
  let { fetch, origin } = options
  let jar = new Map<string, string>()

  function keep(response: Response): Response {
    for (let line of response.headers.getSetCookie()) {
      let [pair = '', ...attributes] = line.split(';')
      let separator = pair.indexOf('=')
      let name = pair.slice(0, separator).trim()
      let value = pair.slice(separator + 1).trim()
      let isGone =
        value === '' || attributes.some((attribute) => /^\s*max-age=0\s*$/i.test(attribute))
      if (isGone) jar.delete(name)
      else jar.set(name, value)
    }
    return response
  }

  function headers(extra: HeadersInit = {}): Headers {
    let all = new Headers(options.headers)
    for (let [name, value] of new Headers(extra)) all.set(name, value)
    if (jar.size > 0) {
      all.set('Cookie', [...jar].map(([name, value]) => `${name}=${value}`).join('; '))
    }
    return all
  }

  /** Any request to `path`, with the jar's cookies, keeping the ones its answer sets. */
  async function request(path: string, init: RequestInit = {}): Promise<Response> {
    let url = new URL(path, origin)
    return keep(await fetch(new Request(url, { ...init, headers: headers(init.headers) })))
  }

  async function get(path: string, extra?: HeadersInit): Promise<Response> {
    return request(path, { headers: extra })
  }

  return {
    cookie: (name: string) => jar.get(name),
    forgetCookie: (name: string) => jar.delete(name),
    /** Puts a cookie into the jar as a response would, `name=value` with its attributes. */
    keepCookie: (line: string) => keep(new Response(null, { headers: { 'Set-Cookie': line } })),
    /** The cookies as they are now, for `restore` to put back after an answer that is lost. */
    snapshot: () => new Map(jar),
    restore(saved: ReadonlyMap<string, string>) {
      jar = new Map(saved)
    },
    get,
    /**
     * `GET path` and every redirect after it, as a browser follows them, such as a silent
     * sign-in's way to the fake Google and back.
     *
     * @returns The answer that redirects no further, and the path it came from.
     */
    async follow(path: string): Promise<{ path: string; response: Response }> {
      let response = await get(path)
      for (let hops = 0; response.status >= 300 && response.status < 400; hops += 1) {
        if (hops === 10) throw new Error(`More than ten redirects from ${path}`)
        path = response.headers.get('Location') ?? ''
        response = await get(path)
      }
      return { path, response }
    },
    request,
    /** Sends `fields` as a form with `Origin: sentFrom`, the app's own unless a test says otherwise. */
    async post(
      path: string,
      fields: FormFields,
      sentFrom = origin,
      extra: HeadersInit = {},
    ): Promise<Response> {
      let body = new URLSearchParams()
      let entries = fields instanceof URLSearchParams ? [...fields] : Object.entries(fields)
      for (let [name, value] of entries) {
        for (let one of typeof value === 'string' ? [value] : value) body.append(name, one)
      }
      let all = new Headers(extra)
      all.set('Origin', sentFrom)
      return request(path, { body, headers: all, method: 'POST' })
    },
    /**
     * _Přihlásit se přes Google_ and the return, as a browser follows them: as `account`, or as
     * whoever the fake Google answers as now.
     */
    async signIn(account?: FakeAccount | Error, redirectTo?: string): Promise<Response> {
      let { signIn } = options
      if (signIn === undefined) throw new Error('This browser was given no sign-in routes.')
      if (account !== undefined) signIn.google.answerAs(account)
      await get(signIn.page)
      let query = redirectTo === undefined ? '' : `?${new URLSearchParams({ redirectTo })}`
      let start = await get(`${signIn.start}${query}`)
      return get(start.headers.get('Location') ?? '')
    },
    /** The CSRF token of the page at `from`, as its forms carry it. */
    async csrfToken(from: string): Promise<string> {
      let html = await (await get(from)).text()
      return /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
    },
  }
}

/**
 * The page with `tied`'s non-breaking spaces as plain ones and every `EmailAddress` whole, so
 * that a test finds an address, or proves it is not there, by its text.
 *
 * @param response The page, or the request that answers with it.
 * @returns Its markup, so flattened.
 */
export async function textOf(response: Response | Promise<Response>): Promise<string> {
  return (await (await response).text())
    .replaceAll('\u00a0', ' ')
    .replace(/<wbr\s*\/?>(?:<span[^>]*>(?=@))?/g, '')
}
