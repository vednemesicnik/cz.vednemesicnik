import { css } from 'remix/component'

import { PHONE } from './page-column.ts'

/* What a `RecordRow` and an `UnlinkedRecordRow` look like alike. */

/** The design system's `.vdm-recordlist > li + li`. */
export const recordItemStyle = css({
  '&:not(:first-child)': { borderTop: '1px solid var(--border)' },
})

/**
 * The design system's `.vdm-recordrow`: the tag beside both lines, and on a phone beside the title
 * alone, with the facts under both. A row without a tag keeps no room for it.
 */
export const recordRowStyle = css({
  alignItems: 'center',
  color: 'inherit',
  display: 'grid',
  gridTemplateAreas: '"title tag" "meta tag"',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  overflowWrap: 'anywhere',
  padding: '16px 20px',
  rowGap: '6px',
  textDecoration: 'none',

  '&:focus-visible': {
    borderRadius: 'var(--radius-lg)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
  [PHONE]: {
    alignItems: 'start',
    gridTemplateAreas: '"title tag" "meta meta"',
    padding: '14px 16px',
    rowGap: '4px',
  },
})
