import { tied } from '@vednemesicnik/ui/public/typography.ts'

/**
 * `32a`: the line and the sentence for a screen reader come this long after the first click, so a
 * page change that is quicker draws nothing. The same threshold as a write's line (`13b`).
 */
export const WAIT_DELAY_MS = 300

/**
 * Set on the submit button of an island that draws its own wait, a spinner in the button or a line
 * on the part that changes: the window line stays away from its write, a redirect included
 * (`32d`).
 */
export const OWN_WAIT_ATTRIBUTE = 'data-own-wait'

/** `OWN_WAIT_ATTRIBUTE`, to spread onto that button. */
export const OWN_WAIT_MARK = { [OWN_WAIT_ATTRIBUTE]: '' }

/**
 * Set on a form at a dialog's own address: where _Otevřít stránku_ leads after its write went
 * unanswered, the address of the dialog's _Zrušit_, because the result shows on the page under the
 * dialog and not in the dialog (`32c`).
 */
export const RETURN_ATTRIBUTE = 'data-return'

/** `RETURN_ATTRIBUTE` with the _Zrušit_ address, to spread onto the dialog's form or its button. */
export function returnMark(cancelHref: string): Record<string, string> {
  return { [RETURN_ATTRIBUTE]: cancelHref }
}

/**
 * Marks the toast of a failed page change, which the browser draws: the layout gives it the place
 * and the room at the page's end that a toast from the server gets (`11f`).
 */
export const PAGE_CHANGE_FAILURE_ATTRIBUTE = 'data-page-change-failure'

/**
 * Marks the alert region at the top of a dialog's body, set to `shown` while it holds the Callout
 * of a failed page change: the body hides an older Callout of the dialog's own then (`32c`).
 */
export const PAGE_CHANGE_CALLOUT_ATTRIBUTE = 'data-page-change-callout'

/**
 * Marks the menu's own region for the sentence below: while the menu is a modal `<dialog>`,
 * everything outside it is `inert`, the document's region included (`32a`).
 */
export const PAGE_CHANGE_STATUS_ATTRIBUTE = 'data-page-change-status'

/**
 * Marks the region of a link page's message while it says that the page's send got no answer
 * (`20c`, `21d`): the server's message from an earlier attempt steps aside for it.
 */
export const NO_ANSWER_ATTRIBUTE = 'data-no-answer'

/** `32a`, through the copywriter (`rwu57hio`). */
export const WAITING_ANNOUNCEMENT = tied`Načítá se stránka.`

/** `32c`: a link, a `GET` form or a step in the history that failed. */
export const PAGE_FAILED = tied`Zkuste stránku otevřít za chvíli znovu.`

/** `32c`: a write that went and whose answer did not come back. */
export const WRITE_FAILED = tied`Zkontrolujte, jestli se změna projevila.`

/** `32c`: the action of the toast after `WRITE_FAILED`. */
export const OPEN_PAGE = tied`Otevřít stránku`

/** A page change as the rules below need it: what it asks for, and from which form. */
export type PageChange = {
  /** The owning form of a submission, `null` for a link or a step in the history. */
  form: object | null
  /** `get` or `post`, as the runtime reports it. */
  method: string
  submitter: object | null
  /** The destination address, absolute. */
  to: string
}

/**
 * What a page change that failed tells the person (`32c`). A write's `href` is where its result
 * shows, or `null` when nothing names a page, and then it has no _Otevřít stránku_.
 */
export type PageChangeFailure = { kind: 'page' } | { href: string | null; kind: 'write' }

/**
 * `32b`: whether `next` only asks again for what `pending` already waits for, so it starts nothing.
 * A `GET` is the same when it asks for the same address, its query included; a write when it is
 * the same form sent by the same button. A step in the history is never a repeat.
 */
export function isRepeat(pending: PageChange, next: PageChange): boolean {
  if (pending.method !== next.method) return false
  if (next.method === 'post') {
    return next.form !== null && next.form === pending.form && next.submitter === pending.submitter
  }
  return withoutHash(next.to) === withoutHash(pending.to)
}

/**
 * `32c`: a write gets the step that looks at the result, the page it was sent from, or the
 * dialog's _Zrušit_ when the form names one; reloading would ask for the form's own address, which
 * only takes a `POST`. Anything else gets the step that tries again.
 */
export function failureOf(change: {
  /**
   * The page on screen when it was sent, which the address bar may no longer show; `null` where
   * only the form can name it, as in a dialog.
   */
  fromUrl: string | null
  method: string
  returnHref: string | null
}): PageChangeFailure {
  if (change.method !== 'post') return { kind: 'page' }
  return { href: change.returnHref ?? change.fromUrl, kind: 'write' }
}

/**
 * `32d`: whether a page change the runtime reports ends the own wait of `form`'s write. A link, a
 * step in the history or another form replaces the write, so its mark goes; the form's own
 * submission and a change inside a named frame, which leaves the page's change running, do not.
 */
export function endsOwnWait(
  change: { element: object | null; frameTarget: string | undefined },
  form: object | null,
): boolean {
  if (change.frameTarget !== undefined) return false
  return form === null || change.element !== form
}

/**
 * How much of `WAIT_DELAY_MS` is left at `now`, counted from the first click of the episode: a
 * page change that replaces a waiting one does not start the count again (`32a`).
 */
export function delayLeft(startedAt: number, now: number): number {
  return Math.max(0, WAIT_DELAY_MS - (now - startedAt))
}

function withoutHash(address: string): string {
  let url = new URL(address)
  url.hash = ''
  return url.href
}
