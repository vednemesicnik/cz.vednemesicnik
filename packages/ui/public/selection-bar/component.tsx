import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { PICKED_SELECTION } from '../selection-mark.ts'

export type SelectionBarProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-selectionbar`; `buttonStyle` gives an outline button in it the
   page's colour. */
const barStyle = css({
  alignItems: 'center',
  backgroundColor: 'var(--primary-light)',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  display: 'none',
  flexWrap: 'wrap',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  gap: '10px',
  gridArea: '1 / 1',
  minHeight: '42px',
  padding: '2px 2px 2px 16px',
  [`${PICKED_SELECTION} &`]: { display: 'flex' },
})

/**
 * The design system's selection bar of a `Selection`: a `SelectionBarCount`, a `SelectionBarSum`
 * where the rows add up, a `SelectionBarSeparator`, only the actions that go for every picked row,
 * as small outline buttons, and a `SelectionBarClear` at the end.
 */
export function SelectionBar(handle: Handle<SelectionBarProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-selection-bar="" mix={[barStyle, mix]} />
  }
}
