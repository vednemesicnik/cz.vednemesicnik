import type { Handle } from 'remix/component'

import { ButtonLink, type ButtonLinkProps } from '../button-link/component.tsx'

export type SettingsActionProps = Omit<ButtonLinkProps, 'aria-label' | 'isFullWidth' | 'size'> & {
  /** What the action is about, in the case its verb takes: _sekci Redakce_ after _Upravit_. */
  thing: string
}

/**
 * The one-word action of a row in Settings, which opens a dialog at its own address: in the
 * `AccessEnd` of an `AccessRow` or the `DetailRowActions` of a `DetailRow`. The row shows what it is
 * about; a screen reader hears it in the link's name. `outline` is for a value still missing.
 *
 * It loads a whole page (`data-rmx-document`), since `autofocus` in the dialog only takes effect when
 * a document loads.
 */
export function SettingsAction(handle: Handle<SettingsActionProps>) {
  return () => {
    let { children, thing, variant = 'ghost', ...attributes } = handle.props
    return (
      <ButtonLink {...attributes} data-rmx-document size="sm" variant={variant}>
        {children}
        <span class="vdm-sr-only"> {thing}</span>
      </ButtonLink>
    )
  }
}
