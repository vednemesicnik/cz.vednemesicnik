import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/** The answer a tile stands for, where many people answer the same options (Schůzky's vote). */
export type RadioTileTone = 'maybe' | 'no' | 'yes'

export type RadioTileProps = Omit<Props<'input'>, 'children' | 'class' | 'role' | 'type'> & {
  /** The words on the tile, which name the choice. */
  children?: RemixNode
  /** The chosen tile takes the answer's colour, as the vote cell shows the same answer. */
  tone?: RadioTileTone
}

/*
 * The design system's `.vdm-radio` and `--tile`: a framed choice whose frame thickens in the
 * primary colour when chosen, 1 px less padding keeping its size. A choice locked while its form
 * waits (`aria-disabled` on the input, ab5f4mdl) keeps a chosen tile as it is and greys the rest,
 * without a change of size.
 */
const tileStyle = css({
  alignItems: 'center',
  backgroundColor: 'var(--bg-primary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  cursor: 'pointer',
  display: 'inline-flex',
  fontFamily: 'var(--font-family)',
  fontSize: '15px',
  fontWeight: 'var(--font-weight-medium)',
  gap: '10px',
  justifyContent: 'center',
  lineHeight: 1.25,
  minHeight: '48px',
  padding: '6px',
  position: 'relative',
  textAlign: 'center',
  textWrap: 'balance',
  transition: 'border-color var(--transition-fast), background-color var(--transition-fast)',

  '&:hover': { borderColor: 'var(--border-hover)' },
  '&:has(:checked)': {
    backgroundColor: 'var(--bg-accent)',
    border: '2px solid var(--primary)',
    color: 'var(--link-strong)',
    fontWeight: 'var(--font-weight-bold)',
    padding: '5px',
  },
  /* `.vdm-radio--yes`, `--maybe`, `--no`: only the chosen tile takes its answer's colour, and
     keeps the 2 px border and the bold. */
  '&[data-tone="yes"]:has(:checked)': {
    backgroundColor: 'var(--badge-emerald-bg)',
    borderColor: 'var(--state-published-border)',
    color: 'var(--badge-emerald-text)',
  },
  '&[data-tone="maybe"]:has(:checked)': {
    backgroundColor: 'var(--badge-amber-bg)',
    borderColor: 'var(--state-pending-border)',
    color: 'var(--badge-amber-text)',
  },
  '&[data-tone="no"]:has(:checked)': {
    backgroundColor: 'var(--bg-tertiary)',
    borderColor: 'var(--border-strong)',
    color: 'var(--text-primary)',
  },
  '&:has(:focus-visible)': { boxShadow: 'var(--focus-shadow)' },
  '&:has([aria-disabled="true"])': { cursor: 'not-allowed' },
  '&:has([aria-disabled="true"]:not(:checked))': {
    backgroundColor: 'var(--bg-disabled)',
    borderColor: 'var(--border)',
    color: 'var(--text-secondary)',
  },
})

/* The radio itself is out of sight; the tile shows the choice and its focus. */
const inputStyle = css({
  appearance: 'none',
  height: '1px',
  margin: 0,
  opacity: 0,
  pointerEvents: 'none',
  position: 'absolute',
  width: '1px',
})

/**
 * One choice of a `RadioTileGroup`: a radio named by the words on its tile. Its attributes reach
 * the `<input>`: `name`, `value`, `checked`; `tone` reaches the tile.
 */
export function RadioTile(handle: Handle<RadioTileProps>) {
  return () => {
    let { children, mix, tone, ...attributes } = handle.props
    return (
      <label data-radio-tile="" data-tone={tone} mix={tileStyle}>
        <input {...attributes} mix={[inputStyle, mix]} type="radio" />
        {children}
      </label>
    )
  }
}
