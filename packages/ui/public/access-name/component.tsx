import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<span>` takes but a class, since the look is the name's own. */
export type AccessNameProps = Omit<Props<'span'>, 'class'> & {
  /** Where the name leads, for a row of something with a page of its own. */
  href?: string
}

/* The design system's `.vdm-access__name`, 14/500. */
const nameStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-medium)',
  lineHeight: 1.4,
})

/* Underlined at rest, since nothing else in the row says that the name leads somewhere. A long one
   has a closed ring on each of its lines, as `Link` has (`34b`). */
const linkStyle = css({
  boxDecorationBreak: 'clone',
  color: 'inherit',
  overflowWrap: 'anywhere',
  textDecoration: 'underline',
  textUnderlineOffset: '2px',
  WebkitBoxDecorationBreak: 'clone',
  '&:hover': { color: 'var(--link-strong)' },
  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

/**
 * The name from Google, or the address in its place while none is known (`EmailAddress`), with
 * `AccessYou` after it on the person's own row. The name of a thing with a page of its own leads
 * there (`href`).
 */
export function AccessName(handle: Handle<AccessNameProps>) {
  return () => {
    let { children, href, mix, ...attributes } = handle.props
    return (
      <span {...attributes} mix={[nameStyle, mix]}>
        {href === undefined ? (
          children
        ) : (
          <a href={href} mix={linkStyle}>
            {children}
          </a>
        )}
      </span>
    )
  }
}
