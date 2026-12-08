import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<span>` takes but a class: a table cell's `role` included. */
export type TabularFigureProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-num`: digits of one width, so a column of them lines up. */
const figureStyle = css({ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' })

/** A number in a table or a list, which never breaks across lines. */
export function TabularFigure(handle: Handle<TabularFigureProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} mix={[figureStyle, mix]} />
  }
}
