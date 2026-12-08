import { css } from 'remix/component'

import { TOAST_ATTRIBUTE, TOAST_CLOSE_ATTRIBUTE } from './toast-attributes.ts'

/*
 * The design system's `.vdm-toast__action`, the look of `ToastActionLink` and of
 * `ToastActionForm`'s button: at the toast's end, centred on its height, never wrapping or
 * shrinking (mndtjoni). Its tap area is 44 px high, out to the toast's end edge and half the gap
 * toward the message; beside a close button it stops 4 px into the 16 px between them, so the two
 * areas meet and never overlap (zulb5phd, vl3galcr). The keyboard ring is the one built for the
 * toast's surface (1pvb5o8r).
 */
export const toastActionStyle = css({
  alignSelf: 'center',
  backgroundColor: 'transparent',
  border: 0,
  color: 'var(--toast-action)',
  cursor: 'pointer',
  flex: 'none',
  fontFamily: 'inherit',
  fontSize: 'inherit',
  fontStyle: 'inherit',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 'inherit',
  marginLeft: 'auto',
  padding: 0,
  position: 'relative',
  textDecoration: 'none',
  whiteSpace: 'nowrap',

  '&::after': {
    content: '""',
    insetBlock: 'min(0px, calc((100% - 44px) / 2))',
    insetInline: '-6px -16px',
    position: 'absolute',
  },
  [`[${TOAST_ATTRIBUTE}]:has([${TOAST_CLOSE_ATTRIBUTE}]) &::after`]: { insetInlineEnd: '-4px' },
  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow-inverse)',
    outline: 'none',
  },
})
