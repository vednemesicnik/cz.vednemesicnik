import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type CalloutTitleProps = Omit<Props<'p'>, 'class'>

/*
 * The design system's `.vdm-callout__title`: 4 px above the sentence under it, and none when it
 * is the callout's last line, which then ends on the callout's padding. Before a list, a group or
 * the actions, their larger top margin wins.
 */
const titleStyle = css({
  color: 'var(--text-primary)',
  display: 'block',
  fontWeight: 'var(--font-weight-semibold)',
  margin: '0 0 4px',

  '&:last-child': { marginBottom: 0 },
})

/**
 * The heading line of a `Callout`: what happened or what is needed, before its sentence, list
 * or actions. Its attributes reach the `<p>` as they are, a `mix` included.
 */
export function CalloutTitle(handle: Handle<CalloutTitleProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <p {...attributes} data-callout-title="" mix={[titleStyle, mix]} />
  }
}
