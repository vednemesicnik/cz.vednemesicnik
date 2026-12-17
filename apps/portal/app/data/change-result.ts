/**
 * Why a change was not made. In Settings, `not-admin` is the one the screen explains: the role was
 * taken away while the form stood open. Of a link, `changed` means somebody changed it or its
 * section's order first, `not-keeper` that the person may no longer keep where it is or goes, and
 * `invalid-url` an address that is not `https:`. Of a guide, `key-taken` means another guide has
 * the key.
 */
export type RefusedChange =
  | 'changed'
  | 'duplicate-group'
  | 'duplicate-name'
  | 'duplicate'
  | 'invalid-url'
  | 'keeps-content'
  | 'key-taken'
  | 'last-admin'
  | 'not-admin'
  | 'not-empty'
  | 'not-found'
  | 'not-keeper'
  | 'self'

export type ChangeResult = { ok: false; reason: RefusedChange } | { ok: true }

export const REFUSED = (reason: RefusedChange): ChangeResult => ({ ok: false, reason })

export const DONE: ChangeResult = { ok: true }
