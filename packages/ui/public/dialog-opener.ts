/** What led to a dialog: a link, or a form that only asks for the dialog's page (`GET`). */
export type DialogOpener = {
  /** The absolute address the link or the form leads to. */
  address: string
  /** It is an item of a `<details>`, such as `ActionMenu`, closed once the dialog stands. */
  isInMenu: boolean
  /** How far down the window stood, in px: a page change takes it to the top. */
  windowTop: number
}

/** The way out of the dialog that was taken: `isKeyboard` is left out where nobody can tell. */
export type DialogClosing = { isKeyboard?: boolean }

/** What the tab remembers from one page to the next. */
export type DialogTrail = { closing: DialogClosing | null; opener: DialogOpener | null }

/** The key of the trail in `sessionStorage`. */
export const DIALOG_TRAIL_KEY = 'dialog-trail'

/** The parts of a click that decide whether it leads to another page in this tab. */
export type LinkClick = Pick<
  MouseEvent,
  'altKey' | 'button' | 'ctrlKey' | 'defaultPrevented' | 'metaKey' | 'shiftKey'
>

/** Whether a click on a link opens its page here, not in a new tab or window or as a download. */
export function isFollowedHere(
  click: LinkClick,
  link: { hasDownload: boolean; target: string },
): boolean {
  return (
    click.button === 0 &&
    !click.defaultPrevented &&
    !click.altKey &&
    !click.ctrlKey &&
    !click.metaKey &&
    !click.shiftKey &&
    !link.hasDownload &&
    (link.target === '' || link.target === '_self')
  )
}

/** The trail as `sessionStorage` holds it; an empty one for a missing or a foreign value. */
export function readTrail(stored: string | null): DialogTrail {
  let empty: DialogTrail = { closing: null, opener: null }
  if (stored === null) return empty
  try {
    let trail = JSON.parse(stored) as Partial<DialogTrail> | null
    return { closing: trail?.closing ?? null, opener: trail?.opener ?? null }
  } catch {
    return empty
  }
}

/** A control on the page that leads to the address the dialog was opened at. */
export type ReturnCandidate<Target> = {
  isInMenu: boolean
  /** What takes the focus: the control, the button of its closed menu, `null` with neither in sight. */
  target: Target | null
}

/**
 * Where the focus goes back to: a name and the „⋯“ of its row may lead to the same dialog, so the
 * one that opened it goes first, and the other stands in when that one is gone. A list drawn once
 * as a table and once for a phone holds each twice, one of them out of sight.
 */
export function returnTarget<Target>(
  opener: DialogOpener,
  candidates: readonly ReturnCandidate<Target>[],
): Target | null {
  let inSight = candidates.filter(({ target }) => target !== null)
  let same = inSight.find(({ isInMenu }) => isInMenu === opener.isInMenu)
  return (same ?? inSight[0])?.target ?? null
}
