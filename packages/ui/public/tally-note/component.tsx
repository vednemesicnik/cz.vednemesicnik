import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type TallyNoteProps = Omit<Props<'span'>, 'class'>

/* `.vdm-tally__note`. */
const noteStyle = css({ gridColumn: '1 / -1' })

/**
 * What a `Tally` says instead of its numbers: a word, or a dash when they did not come, with the
 * reason in a sentence beside the group.
 */
export function TallyNote(handle: Handle<TallyNoteProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} data-tally-note="" mix={[noteStyle, mix]} />
  }
}
