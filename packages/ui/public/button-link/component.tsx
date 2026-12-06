import type { Handle, Props } from 'remix/component'

import { type ButtonLook, buttonAttributes, withButtonStyle } from '../button-style.ts'

export type ButtonLinkProps = Omit<Props<'a'>, 'class' | 'role'> &
  ButtonLook & {
    href: string
  }

/**
 * A link drawn as the design system's `Button`: an action that goes to another page, a dialog's
 * address or a document. Its other attributes reach the `<a>` as they are (`autofocus`, `rel`
 * and `target`, `aria-*`, `data-rmx-document`, a `mix`); a link that opens a new tab ends with
 * `NewTabMark`.
 */
export function ButtonLink(handle: Handle<ButtonLinkProps>) {
  return () => {
    let { isFullWidth, mix, size, tone, variant, ...attributes } = handle.props
    return (
      <a
        {...attributes}
        {...buttonAttributes({ isFullWidth, size, tone, variant })}
        mix={withButtonStyle(mix)}
      />
    )
  }
}
