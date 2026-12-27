import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<ul>` takes but a class, since the look is the list's own. */
export type RecordListProps = Omit<Props<'ul'>, 'class'>

/* The design system's `.vdm-recordlist`. */
const listStyle = css({
  background: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  fontFamily: 'var(--font-family)',
  listStyle: 'none',
  margin: 0,
  minWidth: 0,
  padding: 0,
})

/**
 * A few records of one person under a heading, such as their meetings: a framed list of
 * `RecordRow`s, or `UnlinkedRecordRow`s where nothing more is left of a record. A list whose rows have buttons is a `Queue`, and a long one with columns to compare
 * a `Table`.
 */
export function RecordList(handle: Handle<RecordListProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <ul {...attributes} data-record-list="" mix={[listStyle, mix]} />
  }
}
