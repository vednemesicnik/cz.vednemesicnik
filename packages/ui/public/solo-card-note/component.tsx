import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type SoloCardNoteProps = Omit<Props<'p'>, 'class'> & {
  /** A note that only says who the card is for, in the tertiary text's colour. */
  isQuiet?: boolean
}

/* The design system's `.vdm-signin__note` and `--quiet`. */
const noteStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.5,
  margin: 0,
  textAlign: 'center',
  textWrap: 'pretty',
  '&[data-quiet]': { color: 'var(--text-tertiary)' },
})

/**
 * A small note of a `SoloCard`, under its action. Its attributes reach the `<p>` as they are,
 * a `mix` included.
 */
export function SoloCardNote(handle: Handle<SoloCardNoteProps>) {
  return () => {
    let { isQuiet, mix, ...attributes } = handle.props
    return (
      <p
        {...attributes}
        data-quiet={isQuiet ? '' : undefined}
        data-solo-card-note=""
        mix={[noteStyle, mix]}
      />
    )
  }
}
