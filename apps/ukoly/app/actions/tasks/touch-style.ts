import { css } from 'remix/component'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'

/*
 * A finger gets 44 px on a phone (`13f`). Each goes on a component as its `mix`.
 */

/** A small button, which is 30 px high. */
export const touchStyle = css({
  [PHONE]: {
    position: 'relative',
    '&::after': { content: '""', inset: '-8px', position: 'absolute' },
  },
})

/** A link on a line of its own. */
export const linkTouchStyle = css({
  [PHONE]: { alignItems: 'center', display: 'inline-flex', minHeight: '44px' },
})
