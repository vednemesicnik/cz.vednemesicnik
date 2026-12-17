type EventStreams = {
  /** Ends every event stream still open, each as a response that finished. */
  end(): void
  /**
   * Hands a response back as it came, or, for an event stream, one whose body {@link end} can
   * finish.
   */
  track(response: Response): Response
}

/**
 * Keeps the event streams the host answers, so that a stop can end them.
 *
 * An event stream (`text/event-stream`, the administration's live events) never ends by itself,
 * so a server waiting for its requests would wait for it until the grace period ran out. Ended
 * here, its body closes as a finished response and the source is cancelled, which runs its own
 * cleanup; the browser's `EventSource` reconnects to whichever server answers next.
 *
 * @returns The streams' register, empty until a response is tracked.
 */
export function createEventStreams(): EventStreams {
  const open = new Set<() => void>()

  const track = (response: Response): Response => {
    const contentType = response.headers.get('content-type') ?? ''
    if (!response.body || !contentType.startsWith('text/event-stream'))
      return response

    const reader = response.body.getReader()
    let isFinished = false
    let end = () => {}

    const finish = () => {
      isFinished = true
      open.delete(end)
    }

    const body = new ReadableStream<Uint8Array>({
      cancel(reason) {
        finish()
        return reader.cancel(reason)
      },
      async pull(controller) {
        const { done, value } = await reader.read()
        // A read the end cut short resolves as done, after the body was closed.
        if (isFinished) return
        if (done) {
          finish()
          controller.close()
          return
        }
        controller.enqueue(value)
      },
      start(controller) {
        end = () => {
          if (isFinished) return
          finish()
          reader.cancel().catch(() => {})
          controller.close()
        }
        open.add(end)
      },
    })

    return new Response(body, {
      headers: response.headers,
      status: response.status,
      statusText: response.statusText,
    })
  }

  return {
    end: () => {
      for (const end of open) end()
    },
    track,
  }
}
