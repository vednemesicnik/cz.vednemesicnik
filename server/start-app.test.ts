import { describe, expect, test, vi } from 'vitest'

import { type RunningApp, startApp } from './start-app.ts'

// Promise.withResolvers, which the host's ES2022 lib doesn't type.
const deferred = <T>() => {
  let resolve: (value: T) => void = () => {}
  const promise = new Promise<T>((settle) => {
    resolve = settle
  })
  return { promise, resolve }
}

const REQUEST_URL = 'http://publikace.localhost/sign-in'
const ENVIRONMENT = {
  environment: { NODE_ENV: 'production' },
  refusal: null,
} as const

const runningApp = (): RunningApp => ({
  close: vi.fn(async () => {}),
  fetch: vi.fn(async () => new Response('publikace')),
})

describe('startApp', () => {
  test('hands each request to Publikace once it has started', async () => {
    const app = runningApp()
    const create = vi.fn(async () => app)
    const reportError = vi.fn()
    const hosted = startApp({
      environment: ENVIRONMENT,
      load: async () => create,
      name: 'publikace',
      reportError,
    })

    const response = await hosted.fetch(new Request(REQUEST_URL))

    expect(await response.text()).toBe('publikace')
    expect(create).toHaveBeenCalledWith(
      { NODE_ENV: 'production' },
      { reportError },
    )
  })

  test('hands the app the host’s fetch', async () => {
    const create = vi.fn(async () => runningApp())
    const fetch = vi.fn(async () => new Response('in process'))
    const reportError = vi.fn()
    const hosted = startApp({
      environment: ENVIRONMENT,
      fetch,
      load: async () => create,
      name: 'portal',
      reportError,
    })

    await hosted.fetch(new Request(REQUEST_URL))

    expect(create).toHaveBeenCalledWith(
      { NODE_ENV: 'production' },
      { fetch, reportError },
    )
  })

  test('answers 503, logs and reports once when the start rejects', async () => {
    const failure = new Error(
      'Chybí povinná proměnná prostředí SESSION_SECRET.',
    )
    const logError = vi.fn()
    const reportError = vi.fn()
    const hosted = startApp({
      environment: ENVIRONMENT,
      load: async () => async () => {
        throw failure
      },
      logError,
      name: 'publikace',
      reportError,
    })

    const first = await hosted.fetch(new Request(REQUEST_URL))
    const second = await hosted.fetch(new Request(REQUEST_URL))

    expect(first.status).toBe(503)
    expect(second.status).toBe(503)
    expect(logError).toHaveBeenCalledOnce()
    expect(reportError).toHaveBeenCalledExactlyOnceWith(failure, 'startup')
  })

  test('answers 503 without loading Publikace when the host refuses it', async () => {
    const load = vi.fn()
    const logError = vi.fn()
    const reportError = vi.fn()
    const hosted = startApp({
      environment: { environment: null, refusal: 'NODE_ENV is unset on Fly' },
      load,
      logError,
      name: 'publikace',
      reportError,
    })

    const response = await hosted.fetch(new Request(REQUEST_URL))

    expect(response.status).toBe(503)
    expect(load).not.toHaveBeenCalled()
    expect(logError).toHaveBeenCalledWith(
      '[publikace] not started: NODE_ENV is unset on Fly',
    )
    expect(reportError).toHaveBeenCalledExactlyOnceWith(
      new Error('publikace not started: NODE_ENV is unset on Fly'),
      'startup',
    )
  })

  test('names the app whose start failed', async () => {
    const logError = vi.fn()
    const ucty = startApp({
      environment: ENVIRONMENT,
      load: async () => async () => {
        throw new Error('Chybí povinná proměnná prostředí ADMIN_EMAIL.')
      },
      logError,
      name: 'ucty',
    })

    const response = await ucty.fetch(new Request('http://ucty.localhost/'))

    expect(response.status).toBe(503)
    expect(logError).toHaveBeenCalledWith(
      '[ucty] the start failed:',
      expect.any(Error),
    )
  })

  test('holds a request until the start finishes', async () => {
    const app = runningApp()
    const { promise, resolve } = deferred<RunningApp>()
    const hosted = startApp({
      environment: ENVIRONMENT,
      load: async () => () => promise,
      name: 'publikace',
    })

    const pending = hosted.fetch(new Request(REQUEST_URL))
    resolve(app)

    expect((await pending).status).toBe(200)
  })

  test('closes Publikace after a start still under way', async () => {
    const app = runningApp()
    const { promise, resolve } = deferred<RunningApp>()
    const hosted = startApp({
      environment: ENVIRONMENT,
      load: async () => () => promise,
      name: 'publikace',
    })

    const closing = hosted.close()
    resolve(app)
    await closing

    expect(app.close).toHaveBeenCalledOnce()
  })

  test('closes nothing after a failed start', async () => {
    const hosted = startApp({
      environment: ENVIRONMENT,
      load: async () => {
        throw new Error('missing module')
      },
      logError: vi.fn(),
      name: 'publikace',
    })

    await expect(hosted.close()).resolves.toBeUndefined()
  })
})
