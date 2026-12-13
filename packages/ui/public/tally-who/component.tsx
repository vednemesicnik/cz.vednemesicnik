import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type TallyWhoProps = Omit<Props<'p'>, 'class' | 'id'> & {
  /** What the `TallyOpen` that opens it names as its `controls`. */
  id: string
}

/* `.vdm-tally__who`. */
const whoStyle = css({
  backgroundColor: 'var(--bg-secondary)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: '13px',
  lineHeight: 1.5,
  margin: 0,
  overflowWrap: 'anywhere',
  padding: '8px 12px',
  textWrap: 'pretty',
})

/** The names behind a count of a `Tally`, in the page under its whole row, never in a layer. */
export function TallyWho(handle: Handle<TallyWhoProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <p {...attributes} data-tally-who="" mix={[whoStyle, mix]} />
  }
}
