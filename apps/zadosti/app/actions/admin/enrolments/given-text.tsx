import type { Handle } from 'remix/component'
import { css } from 'remix/component'

/* `.given` in `22-Prihlasky.dc.html`. */
const givenStyle = css({
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  color: 'var(--text-secondary)',
  fontSize: '14px',
  lineHeight: 1.5,
  margin: 0,
  overflowWrap: 'anywhere',
  padding: '12px 14px',
  '& b': { color: 'var(--text-primary)', fontWeight: 600 },
})

/** What the roster holds about one person, in a dialog that offers no choice of them. */
export function GivenText(handle: Handle<{ lines: readonly string[]; name: string }>) {
  return () => {
    let { lines, name } = handle.props
    return (
      <p mix={givenStyle}>
        <b>{name}</b>
        {lines.map((line) => (
          <>
            <br />
            {line}
          </>
        ))}
      </p>
    )
  }
}
