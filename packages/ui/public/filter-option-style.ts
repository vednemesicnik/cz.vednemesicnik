import { css } from 'remix/component'

/**
 * The design system's `.vdm-statefilter__options`: what the panel of a filter offers, in the pick of
 * a `StateFilter` and in a `FilterMenu`. Positioned, so that the hidden words of the rows scrolled
 * out of it stay in it rather than lengthen the page.
 */
export const filterOptionsStyle = css({
  border: 0,
  listStyle: 'none',
  margin: 0,
  maxHeight: 'min(328px, 50vh)',
  minWidth: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  padding: '6px',
  position: 'relative',

  /* Eight and a half rows, six and a half under a finger: the cut row says that more follow. */
  '[data-filter-menu] &': {
    maxHeight: 'min(312px, 50vh)',
    '@media (pointer: coarse)': { maxHeight: 'min(292px, 50vh)' },
  },
})

/**
 * `.vdm-statefilter__option`: one answer, the `<label>` of a checkbox where several hold, or a link
 * where one does. Its mark stands in the first column, chosen or not.
 */
export const filterOptionStyle = css({
  alignItems: 'start',
  borderRadius: 'var(--radius-md)',
  boxSizing: 'border-box',
  color: 'inherit',
  cursor: 'pointer',
  display: 'grid',
  fontVariantNumeric: 'tabular-nums',
  gap: '10px',
  gridTemplateColumns: '16px minmax(0, 1fr) auto',
  lineHeight: 1.4,
  overflowWrap: 'anywhere',
  padding: '8px 10px',
  textDecoration: 'none',

  '&:hover': { backgroundColor: 'var(--bg-tertiary)' },
  '&:focus-visible, &:has(:focus-visible)': {
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
    position: 'relative',
    zIndex: 1,
  },
  '&[aria-current="true"]': { fontWeight: 'var(--font-weight-medium)' },
  '&[href] > svg': { marginTop: '2px' },
  '&[href] > span': { gridColumn: 2 },

  '@media (pointer: coarse)': { minHeight: '44px', paddingBlock: '12px' },
})
