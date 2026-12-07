import { css } from 'remix/component'

/** Marks a callout's action row, which `CalloutActions` and `CalloutActionsForm` draw. */
export const CALLOUT_ACTIONS_ATTRIBUTE = 'data-callout-actions'

/* The design system's `.vdm-callout__actions`: the buttons 10 px under the text, 8 px apart,
   wrapping on a narrow callout. */
export const calloutActionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
  marginTop: '10px',
})
