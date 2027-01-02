import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type ChipProps = Omit<Props<'span'>, 'children' | 'class'> & {
  /** The name, then `ChipNote` and `ChipRemove` where the chip has them. */
  children?: RemixNode
  /** `muted`: dashed and quiet, for something not yet settled. */
  tone?: 'default' | 'muted'
}

/* The design system's `.vdm-chip` and `--muted`. */
const chipStyle = css({
  alignItems: 'center',
  backgroundColor: 'var(--bg-tertiary)',
  border: '1px solid var(--border)',
  /* More than half of one line's height, so one line is a pill and a name over several lines
     keeps the same corners. */
  borderRadius: 'var(--radius-2xl)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'inline-flex',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  gap: '6px',
  lineHeight: 1.4,
  maxWidth: '100%',
  minWidth: 0,
  overflowWrap: 'anywhere',
  padding: '3px 6px 3px 10px',

  '&[data-tone="muted"]': {
    backgroundColor: 'var(--bg-primary)',
    borderColor: 'var(--border-strong)',
    borderStyle: 'dashed',
    color: 'var(--text-secondary)',
  },
})

/**
 * The design system's `Chip`: one chosen thing, a person or a group, with its note and its way
 * out as parts. Its attributes reach the `<span>`, a `mix` included.
 */
export function Chip(handle: Handle<ChipProps>) {
  return () => {
    let { children, mix, tone = 'default', ...attributes } = handle.props
    return (
      <span {...attributes} data-chip="" data-tone={tone} mix={[chipStyle, mix]}>
        {children}
      </span>
    )
  }
}
