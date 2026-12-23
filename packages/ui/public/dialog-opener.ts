/** What led to a dialog: a link, or a form that only asks for the dialog's page (`GET`). */
export type DialogOpener = {
  /** The absolute address the link or the form leads to. */
  address: string
  /** It is an item of a `<details>`, such as `ActionMenu`, closed once the dialog stands. */
  isInMenu: boolean
  /** How far down the window stood, in px: a page change takes it to the top. */
  windowTop: number
}

/** The way out of the dialog that was taken: its _Zrušit_, or the browser's Back (`isBack`), where
    nobody can tell whether from the keyboard. */
export type DialogClosing = { isBack?: boolean; isKeyboard?: boolean }

/** What the tab remembers from one page to the next. */
export type DialogTrail = {
  closing: DialogClosing | null
  /** A link or a form of the page is leading to the next one, rather than the address bar or Back. */
  isLedOn: boolean
  opener: DialogOpener | null
}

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

/**
 * Whether `address` is a page of the app rather than a place on the one at `here`. The very same
 * address is one: after a page change that failed, the browser already shows the page it was for.
 */
export function isPageOfApp(address: string, here: string): boolean {
  let to = new URL(address, here)
  let from = new URL(here)
  let isSame = to.pathname === from.pathname && to.search === from.search
  return to.origin === from.origin && (!isSame || to.hash === '')
}

/**
 * The opener of the dialog that stands at `here`: the one remembered, while the dialog is still its
 * page or was reached by a step from it, such as a refused form. A dialog opened by its address over
 * another one has none.
 */
export function openerOf({ isLedOn, opener }: DialogTrail, here: string): DialogOpener | null {
  if (opener === null || isLedOn) return opener
  return new URL(opener.address).pathname === new URL(here).pathname ? opener : null
}

/** The trail as `sessionStorage` holds it; an empty one for a missing or a foreign value. */
export function readTrail(stored: string | null): DialogTrail {
  let empty: DialogTrail = { closing: null, isLedOn: false, opener: null }
  if (stored === null) return empty
  try {
    let trail = JSON.parse(stored) as Partial<DialogTrail> | null
    return {
      closing: trail?.closing ?? null,
      isLedOn: trail?.isLedOn ?? false,
      opener: trail?.opener ?? null,
    }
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
