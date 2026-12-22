import type { Handle, RemixNode } from 'remix/component'
import { clientEntry, ref } from 'remix/component'

import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { OWN_WAIT_MARK, WAIT_DELAY_MS, watchOwnWaitEnd } from '@vednemesicnik/ui/public/own-wait.ts'
import { WaitLine } from '@vednemesicnik/ui/public/wait-line/component.tsx'

export type QueueCardSubmitProps = {
  /** The id of what the card is about, its `QueueItemHead`'s, which describes the button. */
  aboutId: string
  children: RemixNode
  /** `solid` for the card's main action, `ghost` for _Vrátit_ and _Vyřadit návrh_. */
  variant: 'ghost' | 'solid'
}

/*
 * The card's padding box, rounded as the card is inside its 1px border: `WaitLine` is a square
 * 3px bar, which would stand out past the card's top corners.
 */
const WAITLINE_CLIP = {
  borderRadius: 'calc(var(--radius-lg) - 1px)',
  inset: 0,
  overflow: 'hidden',
  pointerEvents: 'none',
  position: 'absolute',
} as const

/**
 * The submit of a decision on a card of a queue, _Je to souhlas_ or _Vrátit_ in _Ke kontrole_
 * (`13b`), _Vyřadit návrh_ among the proposals for the roster (`16r`). Only the card changes, so
 * after a moment its form waits with the system's line along the card's top edge, and the window
 * line stays away (`32d`). It ends at `reloadComplete`, or as soon as another page change replaces
 * the write. The button stays as it is: a second click on it is dropped by the page change's wait
 * (`32b`).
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
      let { aboutId, children, variant } = handle.props

      /* The line's containing block is the card itself, `QueueItem`, positioned; nothing between
         it and this button is. */
      return (
        <>
          {isWaiting ? (
            <span aria-hidden="true" style={WAITLINE_CLIP}>
              <WaitLine place="edge" />
            </span>
          ) : null}
          <Button
            aria-describedby={aboutId}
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
            variant={variant}
            {...OWN_WAIT_MARK}
          >
            {children}
          </Button>
        </>
      )
    }
  },
)
