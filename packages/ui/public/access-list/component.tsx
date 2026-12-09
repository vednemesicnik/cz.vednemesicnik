import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<ul>` takes but a class, since the look is the list's own. */
export type AccessListProps = Omit<Props<'ul'>, 'class'>

/* The design system's `.vdm-access`: the rows one under another, without a list's marks. */
const listStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  listStyle: 'none',
  margin: 0,
  minWidth: 0,
  padding: 0,
})

/**
 * The design system's access list: who may do what in an app's Settings, one `AccessRow` for
 * each Google account or group.
 */
export function AccessList(handle: Handle<AccessListProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <ul {...attributes} mix={[listStyle, mix]} />
  }
}
