import type { Handle } from 'remix/component'
import { css } from 'remix/component'

/* Whoever made the calendar named it, so the name may be one long word. */
const nameStyle = css({ overflowWrap: 'anywhere' })

/** The name of the calendar a meeting's event is in, or goes into, inside a sentence (`14c`). */
export function CalendarName(handle: Handle<{ name: string }>) {
  return () => <strong mix={nameStyle}>{handle.props.name}</strong>
}
