/** The design system's `.vdm-radio__input`: the dial of a visible radio, 20 px. */
export const RADIO_DIAL_LOOK = {
  appearance: 'none',
  backgroundColor: 'var(--bg-primary)',
  border: '2px solid var(--border-strong)',
  borderRadius: 'var(--radius-full)',
  boxSizing: 'border-box',
  cursor: 'inherit',
  flex: 'none',
  height: '20px',
  margin: 0,
  position: 'relative',
  transition: 'border-color var(--transition-fast)',
  width: '20px',

  '&::before': {
    backgroundColor: 'var(--primary)',
    borderRadius: 'var(--radius-full)',
    content: '""',
    inset: '3px',
    opacity: 0,
    position: 'absolute',
    transition: 'opacity var(--transition-fast)',
  },
  '&:checked': { borderColor: 'var(--primary)' },
  '&:checked::before': { opacity: 1 },
  '&:focus-visible': { borderColor: 'var(--primary)', outline: 'none' },
  '&[aria-disabled="true"]:not(:checked)': { backgroundColor: 'var(--bg-disabled)' },
} as const
