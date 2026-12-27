import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { PHONE } from '../page-column.ts'

/** Everything a `<dl>` takes but a class, since the look is the list's own. */
export type DetailListProps = Omit<Props<'dl'>, 'class'> & {
  /** The terms are of a word or so: they stay beside their values in a list however narrow. */
  hasShortTerms?: boolean
}

/*
 * The design system's `.vdm-detail-list` (`AdminDetailList`), its terms and values bare. The list
 * is its own container, whose query reaches only what is inside it: narrower than 480 px, a term
 * and its value each take the whole row, and the value closes the gap to its term. Short terms keep a
 * narrow column of their own instead.
 */
const listStyle = css({
  containerType: 'inline-size',
  display: 'grid',
  fontSize: '13px',
  gap: '10px 12px',
  gridTemplateColumns: 'var(--detail-label-width) minmax(0, 1fr)',
  lineHeight: 1.5,
  margin: 0,

  '& > dt': { color: 'var(--text-secondary)' },
  '& > dd': { margin: 0, minWidth: 0 },
  '@container (width < 480px)': {
    '&:not([data-short-terms]) > dt': { gridColumn: '1 / -1' },
    '&:not([data-short-terms]) > dd': { gridColumn: '1 / -1', marginTop: '-10px' },
  },
  '&[data-short-terms]': {
    gridTemplateColumns: '90px minmax(0, 1fr)',
    [PHONE]: { gridTemplateColumns: '70px minmax(0, 1fr)' },
  },
})

/**
 * The design system's `AdminDetailList`: a few facts inside a card, a bare `<dt>` and `<dd>` for
 * each, with no lines between them. The hairlined rows of a page's detail are `DetailRows`. Its
 * attributes reach the `<dl>` as they are, a `mix` included.
 */
export function DetailList(handle: Handle<DetailListProps>) {
  return () => {
    let { hasShortTerms = false, mix, ...attributes } = handle.props
    return (
      <dl
        {...attributes}
        data-detail-list=""
        data-short-terms={hasShortTerms ? '' : undefined}
        mix={[listStyle, mix]}
      />
    )
  }
}
