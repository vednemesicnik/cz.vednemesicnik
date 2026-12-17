import { describe, expect, test, vi } from 'vitest'

import { createEventStreams } from './event-streams.ts'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

// An event stream that sends what it is given and never ends by itself.
const eventStream = () => {
  const cancel = vi.fn()
  let send: (text: string) => void = () => {}
  const body = new ReadableStream<Uint8Array>({
    cancel,
    start(controller) {
      send = (text) => controller.enqueue(encoder.encode(text))
    },
  })
  const response = new Response(body, {
    headers: { 'content-type': 'text/event-stream' },
  })
  return { cancel, response, send: (text: string) => send(text) }
}

describe('createEventStreams', () => {
  test('hands back any other response as it came', () => {
    const eventStreams = createEventStreams()
    const response = new Response('<p>Ahoj</p>', {
      headers: { 'content-type': 'text/html; charset=utf-8' },
    })

    expect(eventStreams.track(response)).toBe(response)
  })

  test('passes the events through with the status and headers', async () => {
    const eventStreams = createEventStreams()
    const { response, send } = eventStream()

    const tracked = eventStreams.track(response)
    const reader = tracked.body?.getReader()
    send('event: ping\n\n')

    expect(tracked.status).toBe(200)
    expect(tracked.headers.get('content-type')).toBe('text/event-stream')
    const { value } = (await reader?.read()) ?? {}
    expect(decoder.decode(value)).toBe('event: ping\n\n')
  })

  test('ends an open stream as finished and cancels its source', async () => {
    const eventStreams = createEventStreams()
    const { cancel, response } = eventStream()
    const reader = eventStreams.track(response).body?.getReader()
    const reading = reader?.read()

    eventStreams.end()

    expect(await reading).toEqual({ done: true, value: undefined })
    expect(cancel).toHaveBeenCalledOnce()
  })

  test('leaves alone a stream its reader already cancelled', async () => {
    const eventStreams = createEventStreams()
    const { cancel, response } = eventStream()
    const reader = eventStreams.track(response).body?.getReader()

    await reader?.cancel()
    eventStreams.end()

    expect(cancel).toHaveBeenCalledOnce()
  })

  test('ends a stream tracked after the end as soon as it starts', async () => {
    const eventStreams = createEventStreams()
    eventStreams.end()
    const { cancel, response } = eventStream()

    const reader = eventStreams.track(response).body?.getReader()

    expect(await reader?.read()).toEqual({ done: true, value: undefined })
    expect(cancel).toHaveBeenCalledOnce()
  })

  test('forgets a stream whose source failed, and ends the rest', async () => {
    const eventStreams = createEventStreams()
    const failing = new ReadableStream<Uint8Array>({
      pull() {
        throw new Error('broadcaster')
      },
    })
    const failed = eventStreams.track(
      new Response(failing, {
        headers: { 'content-type': 'text/event-stream' },
      }),
    )
    await expect(failed.body?.getReader().read()).rejects.toThrow('broadcaster')
    const { cancel, response } = eventStream()
    eventStreams.track(response).body?.getReader()

    expect(() => eventStreams.end()).not.toThrow()
    expect(cancel).toHaveBeenCalledOnce()
  })

  test('forgets a stream that ended by itself', async () => {
    const eventStreams = createEventStreams()
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(': ping\n\n'))
        controller.close()
      },
    })
    const tracked = eventStreams.track(
      new Response(body, { headers: { 'content-type': 'text/event-stream' } }),
    )

    expect(await tracked.text()).toBe(': ping\n\n')
    expect(() => eventStreams.end()).not.toThrow()
  })
})
