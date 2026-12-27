import { css } from 'remix/component'

/** The design system's `.vdm-check__input`: the box itself, on the first line of its words. */
export const checkInputStyle = css({
  accentColor: 'var(--primary)',
  cursor: 'inherit',
  flex: 'none',
  height: '16px',
  margin: '2px 0 0',
  width: '16px',

  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
  '&:disabled': { cursor: 'not-allowed' },

  '@media (max-width: 767.98px)': { '[data-row] > &': { margin: 0 } },
  /* A row of a list draws the ring itself. */
  '[data-check-row] > &:focus-visible': { boxShadow: 'none' },
})
