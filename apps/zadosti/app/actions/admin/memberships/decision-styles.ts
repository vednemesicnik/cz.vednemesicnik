import { css } from 'remix/component'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'

/* The parts of `23-Prihlasky-spolek-rozhodnuti.dc.html` that no other kind's box has. */

/** The lead under the facts, which a line sets apart. */
export const ruledStyle = css({ borderTop: '1px solid var(--border)' })

/** A callout that stands in the box where its button would. */
export const calloutSlotStyle = css({ padding: '0 20px 20px' })

/** The action at the row's end, which on a phone starts where the others do. */
export const stackedEndStyle = css({ [PHONE]: { marginInlineStart: 0 } })
