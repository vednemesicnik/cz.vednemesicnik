import type { Handle } from 'remix/component'
import { clientEntry, on } from 'remix/component'
import { Button } from '../button/component.tsx'

export type ShareButtonProps = {
  /** What is shared, for a screen reader, where nothing beside the button says it. */
  about?: string
  label: string
  /** The message the system's share sheet prefills, which stands alone without a preview. */
  text: string
}

/**
 * _Sdílet_, as Publikace's newsroom link draws it (`02b`): opens the system's share sheet with
 * the message prefilled, so a person picks whichever messenger they send to. Only where the browser has
 * `navigator.share` and the pointer is a finger: on a computer the sheet is missing or poor, and
 * _Kopírovat_ into WhatsApp Web is quicker.
 *
 * Nothing is drawn until the page runs in the browser, because the server cannot know.
 */
export const ShareButton = clientEntry(
  import.meta.url,
  function ShareButton(handle: Handle<ShareButtonProps>) {
    let isAvailable = false

    handle.queueTask(() => {
      isAvailable =
        typeof navigator.share === 'function' && window.matchMedia('(hover: none)').matches
      if (isAvailable) handle.update()
    })

    return () => {
      if (!isAvailable) return null
      let { about, label, text } = handle.props

      return (
        <Button
          mix={on('click', () => {
            /* A share sheet closed without sending rejects; there is nothing to say about it. */
            navigator.share({ text }).catch(() => undefined)
          })}
          size="sm"
          variant="outline"
        >
          {label}
          {about === undefined ? null : <span class="vdm-sr-only">{` ${about}`}</span>}
        </Button>
      )
    }
  },
)
