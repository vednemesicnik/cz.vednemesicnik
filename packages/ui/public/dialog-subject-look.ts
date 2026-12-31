import { css } from 'remix/component'

/* The design system's `.vdm-dialog__subject`: the name in the ink of the dialog's title. */
export const dialogSubjectStyle = css({
  display: 'flex',
  flexDirection: 'column',
  margin: 0,
  minWidth: 0,
  '& > strong': { color: 'var(--text-primary)', fontWeight: 'var(--font-weight-semibold)' },
})
