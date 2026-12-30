import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything an `<a>` takes but a class, since the look is the row's own, and a role. */
export type PhoneRowTitleProps = Omit<Props<'a'>, 'class' | 'role'> & { href: string }

/* The design system's `.vdm-phonerow__title`: a long name wraps whole beside the value. */
const titleStyle = css({ flex: '1 1 160px', minWidth: 0, overflowWrap: 'anywhere' })

/* Its link, stretched over the whole row, with the ring on the name alone. */
const linkStyle = css({
  color: 'inherit',
  textDecoration: 'none',
  '&::after': { content: '""', inset: 0, position: 'absolute' },
  '&:hover': { textDecoration: 'underline', textUnderlineOffset: '2px' },
  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

/**
 * What a `PhoneRow` is of, and the way to it: a tap anywhere beside the row's buttons follows this
 * link. Where several rows share a name, the caller tells them apart for a screen reader in
 * `vdm-sr-only`. Its attributes reach the `<a>`.
 */
export function PhoneRowTitle(handle: Handle<PhoneRowTitleProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return (
      <span mix={titleStyle}>
        <a {...attributes} mix={[linkStyle, mix]} />
      </span>
    )
  }
}
