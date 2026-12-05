import type { Handle, Props } from 'remix/component'

export type ButtonLinkProps = Omit<Props<'a'>, 'class' | 'role'> & {
  /** As the design system's `Button`: `primary` for the one action of a page, `ghost` for the way back. */
  emphasis: 'danger' | 'ghost' | 'outline' | 'primary' | 'secondary'
  href: string
  /** The one action that ends a single-column form or page spans the column (fvdpd3ps). */
  isFullWidth?: boolean
  size?: 'lg' | 'md' | 'sm'
}

/**
 * A link drawn as the design system's `Button`: an action that goes to another page, a dialog's
 * address or a document. Its other attributes reach the `<a>` as they are (`autofocus`, `rel`
 * and `target`, `aria-*`, `data-rmx-document`, a `mix`); a link that opens a new tab ends with
 * `NewTabMark`.
 */
export function ButtonLink(handle: Handle<ButtonLinkProps>) {
  return () => {
    let { emphasis, isFullWidth = false, size = 'md', ...attributes } = handle.props
    let classes = ['vdm-btn', `vdm-btn--${emphasis}`]
    if (size !== 'md') classes.push(`vdm-btn--${size}`)
    if (isFullWidth) classes.push('vdm-btn--full-width')

    return <a {...attributes} class={classes.join(' ')} />
  }
}
