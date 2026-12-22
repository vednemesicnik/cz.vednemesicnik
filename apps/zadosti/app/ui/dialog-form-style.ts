import { css } from 'remix/component'

/** A form around a dialog's body and actions, which keeps the 16 px `Dialog` puts between them. */
export const dialogFormStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })
