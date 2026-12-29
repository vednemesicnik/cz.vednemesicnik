import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type DetailHeaderFactsProps = Omit<Props<'p'>, 'class'> & {
  /** The line says that a save failed and what still holds. */
  isError?: boolean
}

/* The design system's `.vdm-detail-header__facts`. An empty one keeps the height of its line. */
const factsStyle = css({
  color: 'var(--text-secondary)',
  flex: '1 0 100%',
  fontSize: '13px',
  lineHeight: 1.5,
  margin: 0,
  minHeight: '1lh',
  minWidth: 0,
  overflowWrap: 'anywhere',
  textWrap: 'pretty',

  '&[data-error]': { color: 'var(--error-text)' },
})

/**
 * The line of facts under a record's title, parted by „·“: whose it is, when it was saved. Left
 * out where there is none, but for a page where the first one comes while it is open, as the
 * _Uloženo 14:22_ of a new record: there the line stands empty from the start with
 * `role="status"`, so the form under it does not move and a screen reader hears what comes.
 */
export function DetailHeaderFacts(handle: Handle<DetailHeaderFactsProps>) {
  return () => {
    let { isError = false, mix, ...attributes } = handle.props
    return (
      <p
        {...attributes}
        data-detail-header-facts=""
        data-error={isError ? '' : undefined}
        mix={[factsStyle, mix]}
      />
    )
  }
}
