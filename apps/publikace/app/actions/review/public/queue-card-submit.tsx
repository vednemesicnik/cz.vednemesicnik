import type { Handle, RemixNode } from 'remix/component'
import { clientEntry, ref } from 'remix/component'

import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { OWN_WAIT_MARK, WAIT_DELAY_MS, watchOwnWaitEnd } from '@vednemesicnik/ui/public/own-wait.ts'

export type QueueCardSubmitProps = {
  /** The card's anchor: the button is described by `reply-{anchor}-about`, which says which reply. */
  anchor: string
  children: RemixNode
  /** `primary` for _Je to souhlas_, `ghost` for _Vrátit_. */
  emphasis: 'ghost' | 'primary'
}

/*
 * The card's padding box, rounded as the card is inside its 1px border: the design system's
 * `.vdm-waitline` is a square 3px bar, which would stand out past the card's top corners.
 */
const WAITLINE_CLIP = {
  borderRadius: 'calc(var(--radius-lg) - 1px)',
  inset: 0,
  overflow: 'hidden',
  pointerEvents: 'none',
  position: 'absolute',
} as const

/**
 * The submit of a decision on a card of _Ke kontrole_, _Je to souhlas_ or _Vrátit_ (`13b`). Only
 * the card changes, so after a moment its form waits with the system's line along the card's top
 * edge, and the window line stays away (`32d`). It ends at `reloadComplete`, or as soon as another
 * page change replaces the write. The button stays as it is: a second click on it is dropped by the
 * page change's wait (`32b`).
 *
 * Without the browser runtime it is an ordinary submit.
 */
export const QueueCardSubmit = clientEntry(
  import.meta.url,
  function QueueCardSubmit(handle: Handle<QueueCardSubmitProps>) {
    let isWaiting = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let form: HTMLFormElement | null = null
    handle.signal.addEventListener('abort', () => clearTimeout(timer), { once: true })

    watchOwnWaitEnd(handle, {
      end: () => {
        clearTimeout(timer)
        if (!isWaiting) return
        isWaiting = false
        handle.update()
      },
      form: () => form,
    })

    return () => {
      let { anchor, children, emphasis } = handle.props

      /* The line's containing block is the card itself, `.vdm-queue-item`, positioned; nothing
         between it and this button is. */
      return (
        <>
          {isWaiting ? (
            <span aria-hidden="true" style={WAITLINE_CLIP}>
              <span
                class="vdm-waitline"
                style={{ left: 0, position: 'absolute', right: 0, top: 0 }}
              ></span>
            </span>
          ) : null}
          <Button
            aria-describedby={`reply-${anchor}-about`}
            emphasis={emphasis}
            mix={ref((node, signal) => {
              form = (node as HTMLButtonElement).form
              form?.addEventListener(
                'submit',
                (event) => {
                  /* A repeated click the page change's wait dropped: the count runs from the
                     first one (`32a`). */
                  if (event.defaultPrevented) return
                  clearTimeout(timer)
                  timer = setTimeout(() => {
                    isWaiting = true
                    handle.update()
                  }, WAIT_DELAY_MS)
                },
                { signal },
              )
            })}
            size="sm"
            type="submit"
            {...OWN_WAIT_MARK}
          >
            {children}
          </Button>
        </>
      )
    }
  },
)
