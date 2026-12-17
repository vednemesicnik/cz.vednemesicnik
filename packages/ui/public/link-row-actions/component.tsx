import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<span>` takes but a class, since the look is the actions' own. */
export type LinkRowActionsProps = Omit<Props<'span'>, 'class'>

/* The canvas's `.rowacts`: the buttons at the row's end, or in a row of their own under the label
   in a narrow `ListBox`, where `button-style.ts` gives them a 44 px tap area on a touch screen. */
const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '4px',
  justifyContent: 'flex-end',
  '@container (width < 480px)': { justifyContent: 'flex-start' },
})

/** A `LinkRow`'s buttons: _Upravit_ and _Odebrat_, or the order's. */
export function LinkRowActions(handle: Handle<LinkRowActionsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} data-link-row-actions="" mix={[actionsStyle, mix]} />
  }
}
