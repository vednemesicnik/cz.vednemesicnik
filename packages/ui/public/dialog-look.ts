/*
 * What the design system's `.vdm-dialog` and its parts look like, for the `Dialog` a page is drawn
 * with and for the native `<dialog>` an island opens.
 */

/** `.vdm-dialog`; a long word breaks anywhere, as in Callout (pnmcwbca). */
export const DIALOG_LOOK = {
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-xl)',
  boxShadow: 'var(--shadow-xl)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '16px',
  overflowWrap: 'anywhere',
  padding: '24px',
}

/** `.vdm-dialog__title`. */
export const DIALOG_TITLE_LOOK = {
  fontSize: '18px',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.35,
  margin: 0,
  textWrap: 'pretty',
}

/** `.vdm-dialog__body`: 12 px between its paragraphs, fields and Callouts in every dialog (0zgyl1ao). */
export const DIALOG_BODY_LOOK = {
  color: 'var(--text-secondary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: 'var(--font-size-sm)',
  gap: '12px',
  lineHeight: 1.5,
}
