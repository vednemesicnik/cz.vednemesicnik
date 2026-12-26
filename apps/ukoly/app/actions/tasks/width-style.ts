import { css } from 'remix/component'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'

/*
 * One fact in two lengths, of which a page shows the one that fits: a date in words, and on a phone
 * in figures (`13f`).
 */

export const wideStyle = css({ [PHONE]: { display: 'none' } })

export const narrowStyle = css({ '@media (min-width: 768px)': { display: 'none' } })
