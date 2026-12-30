import { css } from 'remix/component'

/** The form of a page under Settings: its fields one under another, the submit at its start. */
export const settingsFormStyle = css({
  alignItems: 'stretch',
  display: 'flex',
  flexDirection: 'column',
  gap: '20px',

  '& > button[type="submit"]': { alignSelf: 'flex-start' },
})
