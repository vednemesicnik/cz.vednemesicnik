import type { Handle, Props } from 'remix/component'

import { type ButtonEmphasis, type ButtonSize, buttonClass } from '../button-class.ts'

export type ButtonLinkProps = Omit<Props<'a'>, 'class' | 'role'> & {
  emphasis: ButtonEmphasis
  href: string
  /** The one action that ends a single-column form or page spans the column (fvdpd3ps). */
  isFullWidth?: boolean
  size?: ButtonSize
}

/**
 * A link drawn as the design system's `Button`: an action that goes to another page, a dialog's
 * address or a document. Its other attributes reach the `<a>` as they are (`autofocus`, `rel`
 * and `target`, `aria-*`, `data-rmx-document`, a `mix`); a link that opens a new tab ends with
 * `NewTabMark`.
 */
export function ButtonLink(handle: Handle<ButtonLinkProps>) {
  return () => {
    let { emphasis, isFullWidth, size, ...attributes } = handle.props
    return <a {...attributes} class={buttonClass({ emphasis, isFullWidth, size })} />
  }
}
