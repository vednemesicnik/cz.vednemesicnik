/**
 * Why a change was not made. In Settings, `not-admin` is the one the screen explains: the role was
 * taken away while the form stood open. Of a link, `changed` means somebody changed it or its
 * section's order first, and `not-keeper` that the person may no longer keep where it is or goes.
 */
export type RefusedChange =
  | 'changed'
  | 'duplicate-group'
  | 'duplicate-name'
  | 'duplicate'
  | 'keeps-content'
  | 'last-admin'
  | 'not-admin'
  | 'not-empty'
  | 'not-found'
  | 'not-keeper'
  | 'self'

export type ChangeResult = { ok: false; reason: RefusedChange } | { ok: true }

export const REFUSED = (reason: RefusedChange): ChangeResult => ({ ok: false, reason })

export const DONE: ChangeResult = { ok: true }
