import { WAIT_DELAY_MS } from '@vednemesicnik/ui/public/own-wait.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/**
 * Marks the toast of a failed page change, which the browser draws into the page's `ToastSlot`,
 * where it gets the place and the room a toast from the server gets (`11f`); the layout reads
 * it for the room of the pair it makes with the server's toast (`32e`).
 */
export const PAGE_CHANGE_FAILURE_ATTRIBUTE = 'data-page-change-failure'

/**
 * Marks the alert region at the top of a dialog's body, set to `shown` while it holds the Callout
 * of a failed page change: it hides an older Callout of the dialog's own after it then (`32c`).
 */
export const PAGE_CHANGE_CALLOUT_ATTRIBUTE = 'data-page-change-callout'

/**
 * Marks the menu's own region for the sentence below: while the menu is a modal `<dialog>`,
 * everything outside it is `inert`, the document's region included (`32a`).
 */
export const PAGE_CHANGE_STATUS_ATTRIBUTE = 'data-page-change-status'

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
 * How much of `WAIT_DELAY_MS` is left at `now`, counted from the first click of the episode: the
 * window line and its sentence for a screen reader come that long after it (`32a`), and a page
 * change that replaces a waiting one does not start the count again.
 */
export function delayLeft(startedAt: number, now: number): number {
  return Math.max(0, WAIT_DELAY_MS - (now - startedAt))
}

function withoutHash(address: string): string {
  let url = new URL(address)
  url.hash = ''
  return url.href
}
