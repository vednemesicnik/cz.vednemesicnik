import type { Handle } from 'remix/component'
import { css } from 'remix/component'

/* The canvas's own `.or` (`10c`), which the design system does not have: a word between two
   hairlines that part the card's two ways in. */
const dividerStyle = css({
  alignItems: 'center',
  color: 'var(--text-tertiary)',
  display: 'flex',
  fontFamily: 'var(--font-family)',
  fontSize: '13px',
  gap: '12px',
  '&::before, &::after': {
    backgroundColor: 'var(--border)',
    content: '""',
    flex: 1,
    height: '1px',
  },
})

/** _nebo_ between Google and the personal link on the choice card (`10c`). */
export function OrDivider(_handle: Handle) {
  return () => <div mix={dividerStyle}>nebo</div>
}
