import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is the note's own. */
export type AccessNoteProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-access__note`: a line of its own under the row's who and end, aligned
   with the row's text past the 32 px icon and its 10 px gap. The row wraps around it
   (`AccessRow`). */
const noteStyle = css({
  boxSizing: 'border-box',
  flex: '1 0 100%',
  minWidth: 0,
  paddingInlineStart: '42px',
})

/**
 * What stands wrong with one row's account or group outside the app, and who can put it right: a
 * `Callout` inside, after the row's `AccessWho` and `AccessEnd`.
 */
export function AccessNote(handle: Handle<AccessNoteProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-access-note="" mix={[noteStyle, mix]} />
  }
}
