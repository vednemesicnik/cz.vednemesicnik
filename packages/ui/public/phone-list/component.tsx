import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<ul>` takes but a class, since the look is the list's own. */
export type PhoneListProps = Omit<Props<'ul'>, 'class'>

/* The design system's `.vdm-phonelist`. */
const listStyle = css({
  borderTop: '1px solid var(--border)',
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  listStyle: 'none',
  margin: 0,
  minWidth: 0,
  padding: 0,
})

/**
 * A `Table` whose rows carry actions, as a phone shows it: a `PhoneRow` for each of its rows. The
 * page draws both and the window shows one (`ByWidth`), so the rows say and offer the same thing. A
 * list with nothing to press but its rows is a `RecordList`.
 */
export function PhoneList(handle: Handle<PhoneListProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <ul {...attributes} data-phone-list="" mix={[listStyle, mix]} />
  }
}
