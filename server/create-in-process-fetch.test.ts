import { describe, expect, test, vi } from 'vitest'

import { PORTAL_HOSTS, PUBLIKACE_HOSTS } from './app-hosts.ts'
import { createInProcessFetch } from './create-in-process-fetch.ts'

const setUp = (
  publikaceHandler: (request: Request) => Promise<Response> = async () =>
    new Response('publikace'),
) => {
  const publikace = vi.fn(publikaceHandler)
  const portal = vi.fn(async () => new Response('portal'))
  const fallback = vi.fn(async () => new Response('network'))
  const fetchInProcess = createInProcessFetch(
    () => [
      { fetch: publikace, hosts: PUBLIKACE_HOSTS },
      { fetch: portal, hosts: PORTAL_HOSTS },
    ],
    fallback,
  )
  return { fallback, fetchInProcess, portal, publikace }
}

describe('createInProcessFetch', () => {
  test('hands a request for an app in the process to that app alone', async () => {
    const { fallback, fetchInProcess, portal, publikace } = setUp()

    const response = await fetchInProcess(
      'https://publikace.vednemesicnik.cz/api/v1/portal/waiting',
      { method: 'POST' },
    )

    expect(await response.text()).toBe('publikace')
    expect(publikace).toHaveBeenCalledOnce()
    expect(portal).not.toHaveBeenCalled()
    expect(fallback).not.toHaveBeenCalled()
  })

  test('keeps the URL, the method, the headers and the body of the call', async () => {
    const { fetchInProcess, publikace } = setUp()

    await fetchInProcess(
      'https://publikace.vednemesicnik.cz/api/v1/portal/waiting',
      {
        body: '{"email":"jana.novakova@vednemesicnik.test"}',
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        redirect: 'manual',
      },
    )

    const request = publikace.mock.calls[0][0]
    expect(request.url).toBe(
      'https://publikace.vednemesicnik.cz/api/v1/portal/waiting',
    )
    expect(request.method).toBe('POST')
    expect(request.headers.get('Content-Type')).toBe('application/json')
    expect(request.redirect).toBe('manual')
    expect(await request.text()).toBe(
      '{"email":"jana.novakova@vednemesicnik.test"}',
    )
  })

  test('sends a request for any other host out through the fallback', async () => {
    const { fallback, fetchInProcess, publikace } = setUp()

    const response = await fetchInProcess(
      'https://script.external.test/macros/exec',
    )

    expect(await response.text()).toBe('network')
    expect(fallback).toHaveBeenCalledOnce()
    expect(publikace).not.toHaveBeenCalled()
  })

  test('reads the apps at each call', async () => {
    const apps: { fetch: () => Promise<Response>; hosts: Set<string> }[] = []
    const fallback = vi.fn(async () => new Response('network'))
    const fetchInProcess = createInProcessFetch(() => apps, fallback)
    apps.push({
      fetch: async () => new Response('publikace'),
      hosts: new Set(['publikace.localhost']),
    })

    const response = await fetchInProcess('http://publikace.localhost/')

    expect(await response.text()).toBe('publikace')
  })

  test('rejects with the reason without calling the app when the signal has aborted', async () => {
    const { fetchInProcess, publikace } = setUp()
    const reason = new Error('aborted')

    await expect(
      fetchInProcess('https://publikace.vednemesicnik.cz/', {
        signal: AbortSignal.abort(reason),
      }),
    ).rejects.toBe(reason)
    expect(publikace).not.toHaveBeenCalled()
  })

  test('rejects with the reason when the signal aborts while the app is answering', async () => {
    const { fetchInProcess } = setUp(() => new Promise<Response>(() => {}))
    const controller = new AbortController()
    const reason = new Error('timed out')

    const answer = fetchInProcess('https://publikace.vednemesicnik.cz/', {
      signal: controller.signal,
    })
    controller.abort(reason)

    await expect(answer).rejects.toBe(reason)
  })

  test('passes the app’s rejection on', async () => {
    const failure = new Error('broken')
    const { fetchInProcess } = setUp(async () => {
      throw failure
    })

    await expect(
      fetchInProcess('https://publikace.vednemesicnik.cz/'),
    ).rejects.toBe(failure)
  })
})
