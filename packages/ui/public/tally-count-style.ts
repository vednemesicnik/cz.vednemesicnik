import { css } from 'remix/component'

/** Which calendars a count counts. */
export type TallyTone = 'busy' | 'free' | 'unknown'

/*
 * The design system's `.vdm-tally__count` and its three tones: a dot and a number with the app's
 * word, each tone on its own track of the `Tally`. The dot is decoration, the word says it.
 */
const COUNT = {
  alignItems: 'center',
  display: 'inline-flex',
  gap: '4px',
  justifySelf: 'start',
  whiteSpace: 'nowrap',

  '&::before': {
    border: '1px solid var(--text-tertiary)',
    borderRadius: 'var(--radius-full)',
    boxSizing: 'border-box',
    content: '""',
    flex: 'none',
    height: '8px',
    width: '8px',
  },
  '&[data-tone="free"]': { gridColumn: 1 },
  '&[data-tone="free"]::before': {
    backgroundColor: 'var(--success)',
    borderColor: 'var(--success)',
  },
  '&[data-tone="busy"]': { gridColumn: 2 },
  '&[data-tone="busy"]::before': { backgroundColor: 'var(--text-tertiary)' },
  '&[data-tone="unknown"]': { gridColumn: 3 },
} as const

export const tallyCountStyle = css(COUNT)

/* `.vdm-tally__open`, a count that is a button: 32 px high, caught at 44. */
export const tallyOpenStyle = css({
  ...COUNT,
  backgroundColor: 'transparent',
  border: 0,
  borderRadius: 'var(--radius-md)',
  color: 'var(--link-strong)',
  cursor: 'pointer',
  font: 'inherit',
  fontVariantNumeric: 'inherit',
  fontWeight: 'var(--font-weight-medium)',
  margin: '0 -4px',
  minHeight: '32px',
  padding: '0 4px',
  position: 'relative',
  transition: 'background var(--transition-fast), box-shadow var(--transition-fast)',

  '&::after': { content: '""', inset: '-6px 0', position: 'absolute' },
  '&:hover, &[aria-expanded="true"]': { backgroundColor: 'var(--bg-tertiary)' },
  '&:focus-visible': { boxShadow: 'var(--focus-shadow)', outline: 'none' },
  '& svg': { flex: 'none', marginLeft: '-1px' },
  '&[aria-expanded="true"] svg': { transform: 'rotate(180deg)' },
})
