import { css } from 'remix/component'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'

/** The layout every public form shares (`10a`, `10i`). */

export const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '20px' })

/* The page sets the 8 px between the title and its lead, since neither carries a margin. */
export const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

/* Two columns from 768 px, one below it (`10e`). */
export const namesStyle = css({
  alignItems: 'start',
  display: 'grid',
  gap: '16px',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  [PHONE]: { gap: '20px', gridTemplateColumns: 'minmax(0, 1fr)' },
})

/* The notices' paragraphs, closer to each other than the fields are. */
export const noticesStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

/* `.notice` in `navrh.css`: who sees the data and for how long, above the button. */
export const noticeStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.55,
  margin: 0,
  textWrap: 'pretty',
})
