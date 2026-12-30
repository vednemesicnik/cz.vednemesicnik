import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type DropZoneProps = Omit<Props<'label'>, 'class'> & {
  /** Lets its text and its button wrap onto two rows, as on a narrow phone, in the same height. */
  isWrapping?: boolean
  /** The file was refused or is missing; the sentence stands under the zone, as at every field. */
  isInvalid?: boolean
  /** Files are being dragged over the zone. */
  isOver?: boolean
  /**
   * Its input sends the file with its form, so without script the browser's own chooser stands in
   * the zone, which then says which file was chosen.
   */
  isUsableWithoutScript?: boolean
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
  '&[hidden]': { display: 'none' },
  '@media (scripting: none)': {
    '&[data-usable-without-script] input[type="file"]': {
      height: 'auto',
      opacity: 1,
      pointerEvents: 'auto',
      position: 'static',
      width: '100%',
    },
    '&[data-usable-without-script] > :not(input, [data-drop-zone-thumb])': { display: 'none' },
  },
  '&:has(input:focus-visible)': { boxShadow: 'var(--focus-shadow)' },
  '&[data-invalid]': { borderColor: 'var(--error)' },
  '&[data-invalid]:has(input:focus-visible)': { boxShadow: 'var(--focus-shadow-error)' },
  '&[data-over]': {
    background: 'var(--bg-accent)',
    borderColor: 'var(--border-accent)',
    borderStyle: 'solid',
    color: 'var(--link-strong)',
  },
  '&[data-wrapping]': { flexWrap: 'wrap' },
  /* Choosing is not possible now, the input disabled: drawn as a disabled button, the reason
     stands outside the zone. */
  '&:has(input:disabled)': { cursor: 'not-allowed', opacity: 0.5 },
})

/**
 * The design system's drop zone: a `<label>` over the caller's hidden `<input type="file">`,
 * which it draws the focus ring for, so pressing anywhere on it opens the chooser and files can
 * be dropped on it. Its height is fixed, so no state moves what is under it. A disabled input
 * locks it.
 */
export function DropZone(handle: Handle<DropZoneProps>) {
  return () => {
    let {
      isInvalid = false,
      isOver = false,
      isUsableWithoutScript = false,
      isWrapping = false,
      mix,
      ...attributes
    } = handle.props
    return (
      <label
        {...attributes}
        data-invalid={isInvalid ? '' : undefined}
        data-usable-without-script={isUsableWithoutScript ? '' : undefined}
        data-wrapping={isWrapping ? '' : undefined}
        data-over={isOver ? '' : undefined}
        mix={[dropZoneStyle, mix]}
      />
    )
  }
}
