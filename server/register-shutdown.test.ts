import { serve } from '@remix-run/node-fetch-server'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { createEventStreams } from './event-streams.ts'
import { registerShutdown } from './register-shutdown.ts'

// Promise.withResolvers, which the host's ES2022 lib doesn't type.
const deferred = <T>() => {
  let resolve: (value: T) => void = () => {}
  let reject: (reason: unknown) => void = () => {}
  const promise = new Promise<T>((settle, refuse) => {
    resolve = settle
    reject = refuse
  })
  return { promise, reject, resolve }
}

const setUp = (onShutdown?: () => Promise<void>) => {
  const stopped = deferred<void>()
  const listeners = new Map<string, () => void>()
  const server = { stop: vi.fn((_closeActive?: boolean) => stopped.promise) }
  const exit = vi.fn()

  registerShutdown({
    exit,
    exitMilliseconds: 4500,
    graceMilliseconds: 4000,
    onShutdown,
    server,
    subscribe: (signal, listener) => listeners.set(signal, listener),
  })

  return {
    exit,
    failStop: stopped.reject,
    finishStop: () => stopped.resolve(),
    send: (signal: string) => listeners.get(signal)?.(),
    server,
  }
}

describe('registerShutdown', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // Lets the promises the shutdown chains settle, without moving the clock.
  const flush = () => vi.advanceTimersByTimeAsync(0)

  test('drains the server and exits once open requests finish', async () => {
    const { exit, finishStop, send, server } = setUp()

    send('SIGTERM')
    await flush()

    expect(server.stop).toHaveBeenCalledExactlyOnceWith()
    expect(exit).not.toHaveBeenCalled()

    finishStop()
    await flush()

    expect(exit).toHaveBeenCalledWith(0)
  })

  test('stops the rest alongside the server and exits once both are done', async () => {
    const { promise, resolve } = deferred<void>()
    const onShutdown = vi.fn(() => promise)
    const { exit, finishStop, send } = setUp(onShutdown)

    send('SIGTERM')

    expect(onShutdown).toHaveBeenCalledOnce()

    finishStop()
    await flush()
    expect(exit).not.toHaveBeenCalled()

    resolve()
    await flush()
    expect(exit).toHaveBeenCalledWith(0)
  })

  test('exits when stopping the rest fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { exit, finishStop, send } = setUp(async () => {
      throw new Error('queue')
    })

    send('SIGTERM')
    finishStop()
    await flush()

    expect(exit).toHaveBeenCalledWith(0)
    expect(console.error).toHaveBeenCalled()
  })

  test('exits when the server fails to stop', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { exit, failStop, send } = setUp()

    send('SIGTERM')
    failStop(new Error('close'))
    await flush()

    expect(exit).toHaveBeenCalledWith(0)
    expect(console.error).toHaveBeenCalled()
  })

  test('cuts the requests still open when the grace period runs out, then exits', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { exit, finishStop, send, server } = setUp()

    send('SIGINT')
    await vi.advanceTimersByTimeAsync(3999)
    expect(server.stop).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(1)
    expect(server.stop).toHaveBeenLastCalledWith(true)
    expect(exit).not.toHaveBeenCalled()

    finishStop()
    await flush()
    expect(exit).toHaveBeenCalledWith(0)
  })

  test('exits at its limit when an app still holds the shutdown, cutting nothing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { exit, finishStop, send, server } = setUp(
      () => new Promise(() => {}),
    )

    send('SIGTERM')
    finishStop()
    await vi.advanceTimersByTimeAsync(4499)
    expect(exit).not.toHaveBeenCalled()
    expect(server.stop).toHaveBeenCalledExactlyOnceWith()
    expect(warn).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(exit).toHaveBeenCalledWith(0)
    expect(warn).toHaveBeenCalledWith(
      '[server] the apps outlived the shutdown limit, exiting',
    )
  })

  test('leaves no timer behind once it has exited', async () => {
    const { exit, finishStop, send } = setUp()

    send('SIGTERM')
    finishStop()
    await flush()

    expect(exit).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  test('shuts down once when both signals arrive', () => {
    const { send, server } = setUp()

    send('SIGTERM')
    send('SIGINT')

    expect(server.stop).toHaveBeenCalledOnce()
  })
})

describe('registerShutdown with a served event stream', () => {
  test('ends the stream and exits before the grace period', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const eventStreams = createEventStreams()
    // Node sends the head with the first chunk, so the stream opens with a comment.
    const server = await serve({
      fetch: () =>
        eventStreams.track(
          new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(new TextEncoder().encode(': open\n\n'))
              },
            }),
            { headers: { 'content-type': 'text/event-stream' } },
          ),
        ),
      hostname: '127.0.0.1',
      port: 0,
    })
    const exited = deferred<number>()
    let shutdown = () => {}

    registerShutdown({
      exit: exited.resolve,
      onShutdown: async () => eventStreams.end(),
      server,
      subscribe: (_signal, listener) => {
        shutdown = listener
      },
    })

    const response = await fetch(server.url)
    const reading = response.text()
    const startedAt = performance.now()
    shutdown()

    expect(await reading).toBe(': open\n\n')
    expect(await exited.promise).toBe(0)
    expect(performance.now() - startedAt).toBeLessThan(1000)
    expect(warn).not.toHaveBeenCalled()
  })
})
