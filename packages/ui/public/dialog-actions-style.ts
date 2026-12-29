import { css } from 'remix/component'

/** Marks a dialog's action row, which `DialogActions` and `DialogActionsForm` draw. */
export const DIALOG_ACTIONS_ATTRIBUTE = 'data-dialog-actions'

/* The design system's `.vdm-dialog__actions`: the buttons at the dialog's end, 8 px apart, on more
   lines where they do not fit. */
export const dialogActionsStyle = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
  justifyContent: 'flex-end',
  paddingTop: '4px',
})
