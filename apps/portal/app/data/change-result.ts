/**
 * Why a change of Settings was not made. `not-admin` is the one the screen explains: the role was
 * taken away while the form stood open.
 */
export type RefusedChange =
  | 'duplicate-group'
  | 'duplicate-name'
  | 'duplicate'
  | 'keeps-content'
  | 'last-admin'
  | 'not-admin'
  | 'not-found'
  | 'self'

export type ChangeResult = { ok: false; reason: RefusedChange } | { ok: true }

export const REFUSED = (reason: RefusedChange): ChangeResult => ({ ok: false, reason })

export const DONE: ChangeResult = { ok: true }
