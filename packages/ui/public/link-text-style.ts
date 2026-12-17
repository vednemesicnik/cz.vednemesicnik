import { css } from 'remix/component'

/*
 * The canvas's `.lk__t`, `.lk__d` and `.lk__h` (Portál's `11a`, `15a`): a link's label, a quieter
 * line of what it is, and where it leads in the quietest. A label a person wrote can be long, so
 * every line breaks anywhere rather than overflow.
 */

export const linkLabelStyle = css({
  color: 'var(--text-primary)',
  fontSize: '15px',
  fontWeight: 'var(--font-weight-semibold)',
  overflowWrap: 'anywhere',
  textDecoration: 'none',
  textWrap: 'pretty',

  '&:hover': { color: 'var(--link-strong)', textDecoration: 'underline' },
  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

export const linkDescriptionStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.45,
  overflowWrap: 'anywhere',
})

export const linkDestinationStyle = css({
  color: 'var(--text-tertiary)',
  fontSize: '12px',
  overflowWrap: 'anywhere',
})

/** The column of the three in a `LinkRow`. */
export const linkTextStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  minWidth: 0,
})
