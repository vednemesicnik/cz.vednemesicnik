import { css } from 'remix/component'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'

/* `.lead2` and `.inbox` in `23-Prihlasky-spolek-rozhodnuti.dc.html`. */

export const leadStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '14px',
  lineHeight: 1.55,
  margin: 0,
  padding: '16px 20px',
  textWrap: 'pretty',
})

/** The lead under the facts, which a line sets apart. */
export const ruledStyle = css({ borderTop: '1px solid var(--border)' })

/** A callout that stands in the box where its button would. */
export const calloutSlotStyle = css({ padding: '0 20px 20px' })

/** Actions under one another on a phone, each from the left. */
export const stackedStyle = css({ [PHONE]: { alignItems: 'flex-start', flexDirection: 'column' } })

/** The action at the row's end, which on a phone starts where the others do. */
export const stackedEndStyle = css({ [PHONE]: { marginInlineStart: 0 } })
