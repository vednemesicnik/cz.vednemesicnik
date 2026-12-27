import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { PHONE } from '../page-column.ts'

/** Everything an `<a>` takes but a class, since the look is the row's own, and a role: a row stays a link. */
export type RecordRowProps = Omit<Props<'a'>, 'class' | 'role'> & { href: string }

/* The design system's `.vdm-recordlist > li + li`. */
const itemStyle = css({ '&:not(:first-child)': { borderTop: '1px solid var(--border)' } })

/* The design system's `.vdm-recordrow`: the tag beside both lines, and on a phone beside the title
   alone, with the facts under both. A row without a tag keeps no room for it. */
const rowStyle = css({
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

/**
 * One record of a `RecordList`, wholly one link with nothing else to press inside: a
 * `RecordRowTitle`, a `RecordRowMeta` and, where the rows of the list differ by it, a
 * `RecordRowTag`. Its attributes reach the `<a>`.
 */
export function RecordRow(handle: Handle<RecordRowProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return (
      <li mix={itemStyle}>
        <a {...attributes} data-record-row="" mix={[rowStyle, mix]} />
      </li>
    )
  }
}
