import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type RadioTileProps = Omit<Props<'input'>, 'children' | 'class' | 'role' | 'type'> & {
  /** The words on the tile, which name the choice. */
  children?: RemixNode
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
 * the `<input>`: `name`, `value`, `checked`.
 */
export function RadioTile(handle: Handle<RadioTileProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <label data-radio-tile="" mix={tileStyle}>
        <input {...attributes} mix={[inputStyle, mix]} type="radio" />
        {children}
      </label>
    )
  }
}
