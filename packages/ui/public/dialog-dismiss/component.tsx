import type { Handle } from 'remix/component'
import { clientEntry, ref } from 'remix/component'

import { DIALOG_CANCEL_ATTRIBUTE } from '../dialog-cancel-mark.ts'

/** The parts of a key press that decide whether it closes a dialog. */
export type DialogKey = Pick<
  KeyboardEvent,
  | 'altKey'
  | 'ctrlKey'
  | 'defaultPrevented'
  | 'isComposing'
  | 'key'
  | 'metaKey'
  | 'repeat'
  | 'shiftKey'
>

/**
 * Whether a key press closes the dialog: a plain Esc that nothing inside the dialog took for
 * itself (`preventDefault`, as `ActionMenu` does), not one that ends an IME composition, and not a
 * held key repeating after the first press already left.
 */
export function isDialogEscape(event: DialogKey): boolean {
  return (
    event.key === 'Escape' &&
    !event.defaultPrevented &&
    !event.isComposing &&
    !event.repeat &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey
  )
}

/**
 * Esc in a `Dialog` presses the dialog's way out, the link `DialogCancel` or `PendingSubmit`'s
 * `cancel` draws, so it goes where _Zpět_ goes, by the same page change, with focus landing as
 * after a click. Without that link, which a waiting `PendingSubmit` draws as a locked button, Esc
 * does nothing; so too from a submit of the dialog until its answer stands, since following the
 * link then would replace the write's page change. It listens on `document`, because focus may
 * rest on `<body>` and the page under the dialog is `inert`. It renders a hidden `<span>` first in
 * the backdrop, the element it reaches the dialog from.
 */
export const DialogDismiss = clientEntry(import.meta.url, function DialogDismiss(handle: Handle) {
  let isSending = false
  if (typeof window !== 'undefined') {
    handle.frame.addEventListener(
      'reloadComplete',
      () => {
        isSending = false
      },
      { signal: handle.signal },
    )
  }

  return () => (
    <span
      hidden
      mix={ref((node, signal) => {
        let backdrop = (node as HTMLElement).parentElement
        if (backdrop === null) return
        /* Bubbling on `document`, after the page's own handlers: a submit one of them
           cancelled sends nothing. */
        document.addEventListener(
          'submit',
          (event) => {
            if (!event.defaultPrevented && backdrop.contains(event.target as Node)) {
              isSending = true
            }
          },
          { signal },
        )
        /* Brought back from the browser's cache, the dialog waits for nothing. */
        window.addEventListener(
          'pageshow',
          () => {
            isSending = false
          },
          { signal },
        )
        document.addEventListener(
          'keydown',
          (event) => {
            if (isSending || !isDialogEscape(event)) return
            /* This Escape is that of a `Popover` open in the dialog, which the browser shuts. */
            if (backdrop.querySelector('[popover="auto"]:popover-open') !== null) return
            let link = backdrop.querySelector<HTMLAnchorElement>(
              `a[${DIALOG_CANCEL_ATTRIBUTE}][href]`,
            )
            if (link === null) return
            event.preventDefault()
            link.click()
          },
          { signal },
        )
      })}
    />
  )
})
