import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type DropZoneProps = Omit<Props<'label'>, 'class'> & {
  /** For one file, whose name it shows: lower, and taller only for a name of more lines. */
  isGrowing?: boolean
  /** Lets its text and its button wrap onto two rows, as on a narrow phone, in the same height. */
  isWrapping?: boolean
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
  '&:has(input[aria-invalid="true"])': { borderColor: 'var(--error)' },
  '&[data-over]': {
    background: 'var(--bg-accent)',
    borderColor: 'var(--border-accent)',
    borderStyle: 'solid',
    color: 'var(--link-strong)',
  },
  '&[data-growing]': { height: 'auto', minHeight: '80px' },
  '&[data-wrapping]': { flexWrap: 'wrap' },
  /* Choosing is not possible now, the input disabled: drawn as a disabled button, the reason
     stands outside the zone. */
  '&:has(input:disabled)': { cursor: 'not-allowed', opacity: 0.5 },
})

/**
 * The design system's drop zone: a `<label>` over the caller's hidden `<input type="file">`,
 * which it draws the focus ring for, so pressing anywhere on it opens the chooser and files can
 * be dropped on it. Its height is fixed unless `isGrowing`, so no state moves what is under it. An
 * input marked `aria-invalid` turns its border red, a disabled one locks it.
 */
export function DropZone(handle: Handle<DropZoneProps>) {
  return () => {
    let { isGrowing = false, isOver = false, isWrapping = false, mix, ...attributes } = handle.props
    return (
      <label
        {...attributes}
        data-growing={isGrowing ? '' : undefined}
        data-wrapping={isWrapping ? '' : undefined}
        data-over={isOver ? '' : undefined}
        mix={[dropZoneStyle, mix]}
      />
    )
  }
}
