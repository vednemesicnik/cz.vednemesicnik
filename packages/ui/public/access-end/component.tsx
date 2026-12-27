import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is its own. */
export type AccessEndProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-access__end`: centred on the row, never wrapping. Under the text of a
   narrow list, the buttons' words align with it: 42 px less the 16 px inside a small ghost button. */
const endStyle = css({
  alignItems: 'center',
  display: 'inline-flex',
  flex: 'none',
  gap: '6px',

  '@container access-list (width < 480px)': {
    '[data-stacks-actions] > * > &:has(> :is(a, button, form))': { marginInlineStart: '26px' },
  },
})

/** The row's actions, each a link, a button or its form, or the row's tag, on its right. */
export function AccessEnd(handle: Handle<AccessEndProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-access-end="" mix={[endStyle, mix]} />
  }
}
