import { css } from 'remix/component'

/** The band over the standing orders that says where things stand. */
export const quietBandStyle = css({
  alignItems: 'center',
  background: 'var(--color-neutral-100)',
  borderRadius: 'var(--radius-md)',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: 'var(--font-size-xs)',
  gap: '14px',
  lineHeight: 'var(--line-height-xs)',
  marginBottom: '22px',
  padding: '12px 15px',
})
