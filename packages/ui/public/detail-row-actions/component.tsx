import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<dd>` takes but a class, since the look is the actions' own. */
export type DetailRowActionsProps = Omit<Props<'dd'>, 'class'>

/* The design system's `.vdm-detail-row__actions`, not drawn while empty. */
const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '16px',
  margin: 0,

  '&:empty': { display: 'none' },
})

/** What can be done with the value of a `DetailRow`, or a word about it, in its last column. */
export function DetailRowActions(handle: Handle<DetailRowActionsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <dd {...attributes} mix={[actionsStyle, mix]} />
  }
}
