import type { Handle } from 'remix/component'
import { clientEntry, css, on } from 'remix/component'
import { Button } from '../button/component.tsx'

export type ShareButtonProps = {
  /** What is shared, for a screen reader, where nothing beside the button says it. */
  about?: string
  /**
   * Where the button would move what is already drawn when it appears: on a touch screen its place
   * is kept, empty, until the browser says whether it shares.
   */
  isPlaceKept?: boolean
  label: string
  /** The message the system's share sheet prefills, which stands alone without a preview. */
  text: string
}

const placeStyle = css({
  alignSelf: 'stretch',
  display: 'flex',
  '&[data-waiting]': { display: 'none' },
  '@media (hover: none)': { '&[data-waiting]': { display: 'flex', visibility: 'hidden' } },
})

/**
 * _Sdílet_, as Publikace's newsroom link draws it (`02b`): opens the system's share sheet with
 * the message prefilled, so a person picks whichever messenger they send to. Only where the browser has
 * `navigator.share` and the pointer is a finger: on a computer the sheet is missing or poor, and
 * _Kopírovat_ into WhatsApp Web is quicker.
 *
 * Nothing is seen until the page runs in the browser, because the server cannot know.
 */
export const ShareButton = clientEntry(
  import.meta.url,
  function ShareButton(handle: Handle<ShareButtonProps>) {
    /* `null` until the browser is asked. */
    let isAvailable: boolean | null = null

    handle.queueTask(() => {
      isAvailable =
        typeof navigator.share === 'function' && window.matchMedia('(hover: none)').matches
      if (isAvailable || handle.props.isPlaceKept === true) handle.update()
    })

    return () => {
      let { about, isPlaceKept = false, label, text } = handle.props
      if (isAvailable === false || (isAvailable === null && !isPlaceKept)) return null

      let button = (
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
      return isPlaceKept ? (
        <span data-waiting={isAvailable === null ? '' : undefined} mix={placeStyle}>
          {button}
        </span>
      ) : (
        button
      )
    }
  },
)
