type EventStreams = {
  /**
   * Ends every event stream still open, each as a response that finished, and every one tracked
   * from now on as soon as it starts.
   */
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
  let isEnded = false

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
        const read = await reader.read().catch((error: unknown) => {
          finish()
          throw error
        })
        // A read the end cut short resolves as done, after the body was closed.
        if (isFinished) return
        if (read.done) {
          finish()
          controller.close()
          return
        }
        controller.enqueue(read.value)
      },
      start(controller) {
        end = () => {
          if (isFinished) return
          finish()
          reader.cancel().catch(() => {})
          try {
            controller.close()
          } catch {
            // Errored already, so there is nothing to finish.
          }
        }
        open.add(end)
        // A stream answered while the server stops would hold the stop until its grace ran out.
        if (isEnded) end()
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
      isEnded = true
      for (const end of open) end()
    },
    track,
  }
}
