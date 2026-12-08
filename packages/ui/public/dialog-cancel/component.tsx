import type { Handle, Props } from 'remix/component'

import { ButtonLink } from '../button-link/component.tsx'
import { DIALOG_CANCEL_MARK } from '../dialog-cancel-mark.ts'

export type DialogCancelProps = Omit<Props<'a'>, 'class' | 'role'> & {
  /** The page under the dialog, or where the dialog was opened from. */
  href: string
}

/**
 * A `Dialog`'s way out, _Zrušit_ or _Zavřít_: a ghost link before the dialog's submit, as the
 * design system's `Dialog` draws its cancel. Esc in the dialog presses it. Its other attributes
 * reach the `<a>` as they are, `autofocus` where focus starts on the way back so Enter on arrival
 * sends nothing. The way out of a dialog whose submit is a `PendingSubmit` is that submit's
 * `cancel`, which carries the same mark.
 */
export function DialogCancel(handle: Handle<DialogCancelProps>) {
  return () => <ButtonLink {...handle.props} {...DIALOG_CANCEL_MARK} size="sm" variant="ghost" />
}
