import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type DetailHeaderActionsProps = Omit<Props<'div'>, 'class'>

/* Beside the title, buttons 40 px high are centred on its first line. */
const LEVEL = 'calc((var(--page-title-font-size) * var(--page-title-line-height) - 40px) / 2)'

/* The design system's `.vdm-detail-header__actions`. */
const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flex: '0 1 auto',
  flexWrap: 'wrap',
  gap: '8px',
  maxWidth: '100%',

  '&:has(> :only-child > [data-action-menu])': { marginBlockStart: LEVEL },
  '@container detail-header (width >= 732px)': {
    justifyContent: 'flex-end',
    marginBlockStart: LEVEL,
  },
})

/**
 * What can be done with the record of a `DetailHeader`: the main action, at most one beside it,
 * and `⋯` last, every one of the `md` size, the last button and `⋯` in an `ActionMenuGroup`. They
 * stand at the end of the title's row, and under the facts in a header narrower than 732 px, but
 * for a lone `⋯`. Left out where there is no action; where a role can do nothing with the record,
 * a `DetailHeaderNote` stands here instead.
 */
export function DetailHeaderActions(handle: Handle<DetailHeaderActionsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-detail-header-actions="" mix={[actionsStyle, mix]} />
  }
}
