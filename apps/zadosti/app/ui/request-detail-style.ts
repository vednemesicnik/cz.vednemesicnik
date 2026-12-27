import { css } from 'remix/component'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'

/** The layout of one request's page, whatever its kind (`20c`, `21b`). */

/* `.det` in `20-Sprava.dc.html`. */
export const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '24px',
  maxInlineSize: '860px',
  width: '100%',
})

/* `.box` in `navrh.css`. */
export const boxStyle = css({
  background: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  display: 'flex',
  flexDirection: 'column',
})

/* `.facts`: the label and its value, the label over the value on a phone. */
export const factsStyle = css({
  alignItems: 'baseline',
  display: 'grid',
  fontSize: '14px',
  gap: '10px 20px',
  gridTemplateColumns: '180px minmax(0, 1fr)',
  margin: 0,
  padding: '16px 20px',
  '& dt': { color: 'var(--text-secondary)' },
  '& dd': { margin: 0, minWidth: 0, overflowWrap: 'anywhere' },
  [PHONE]: {
    gap: '2px',
    gridTemplateColumns: 'minmax(0, 1fr)',
    '& dd + dt': { marginTop: '10px' },
  },
})

export const metaStyle = css({ color: 'var(--text-secondary)', fontSize: '13px' })

export const messageStyle = css({ whiteSpace: 'pre-wrap' })

/*
 * `.steps` and `.acts` of `20-Sprava.dc.html`. A word with no space (the contact address, the
 * numbered address) breaks anywhere, as in the facts and in the design system's Dialog.
 */
export const stepsStyle = css({
  color: 'var(--text-secondary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: '14px',
  gap: '8px',
  lineHeight: 1.55,
  margin: 0,
  overflowWrap: 'anywhere',
  padding: '16px 20px 16px 40px',
  '& b': { color: 'var(--text-primary)', fontWeight: 600 },
})

export const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  padding: '0 20px 20px',
})

/* _Zamítnout_, or _Ukončit bez potvrzení_, stands apart at the row's end (`20c`, `21b`); on a phone
   it wraps under the others. */
export const endSlotStyle = css({ marginInlineStart: 'auto' })

/* `.lead2` of `22-Prihlasky.dc.html`. */
export const leadStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '14px',
  lineHeight: 1.55,
  margin: 0,
  padding: '16px 20px',
  textWrap: 'pretty',
})

/* Actions under one another on a phone, each from the left: a waiting label is longer, and would
   wrap the row mid-wait. */
export const stackedStyle = css({ [PHONE]: { alignItems: 'flex-start', flexDirection: 'column' } })

export const historyBoxStyle = css({ padding: '10px 20px' })
