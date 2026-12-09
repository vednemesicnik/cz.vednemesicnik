import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type ChipNoteProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-chip__note`. */
const noteStyle = css({ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' })

/** The quiet words after a chip's name: how many people a group is (`12a`). */
export function ChipNote(handle: Handle<ChipNoteProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} data-chip-note="" mix={[noteStyle, mix]} />
  }
}
