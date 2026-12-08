import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type DropZoneProps = Omit<Props<'label'>, 'class'> & {
  /** Lets the zone's height follow its text, which a phone wraps over two lines. */
  isGrowing?: boolean
  /** Files are being dragged over the zone. */
  isOver?: boolean
}

const dropZoneStyle = css({
  alignItems: 'center',
  background: 'var(--bg-primary)',
  border: '1px dashed var(--border-strong)',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  color: 'var(--text-secondary)',
  cursor: 'pointer',
  display: 'flex',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  gap: '14px',
  height: '96px',
  padding: '12px 16px',
  position: 'relative',
  '& input[type="file"]': {
    height: '1px',
    opacity: 0,
    pointerEvents: 'none',
    position: 'absolute',
    width: '1px',
  },
  '&:has(input:focus-visible)': { boxShadow: 'var(--focus-shadow)' },
  '&[data-over]': {
    background: 'var(--bg-accent)',
    borderColor: 'var(--border-accent)',
    borderStyle: 'solid',
    color: 'var(--link-strong)',
  },
  '&[data-growing]': { flexWrap: 'wrap', height: 'auto', minHeight: '96px' },
  /* Choosing is not possible now, the input disabled: drawn as a disabled button, the reason
     stands outside the zone. */
  '&:has(input:disabled)': { cursor: 'not-allowed', opacity: 0.5 },
})

/**
 * The design system's drop zone: a `<label>` over the caller's hidden `<input type="file">`,
 * which it draws the focus ring for, so pressing anywhere on it opens the chooser and files can
 * be dropped on it. Its height is fixed, so no state moves what is under it, unless `isGrowing`
 * lets it follow its text. A disabled input locks it.
 */
export function DropZone(handle: Handle<DropZoneProps>) {
  return () => {
    let { isGrowing = false, isOver = false, mix, ...attributes } = handle.props
    return (
      <label
        {...attributes}
        data-growing={isGrowing ? '' : undefined}
        data-over={isOver ? '' : undefined}
        mix={[dropZoneStyle, mix]}
      />
    )
  }
}
