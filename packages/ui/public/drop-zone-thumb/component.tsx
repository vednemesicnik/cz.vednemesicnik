import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type DropZoneThumbProps = Omit<
  Props<'img'>,
  'alt' | 'class' | 'height' | 'role' | 'src' | 'width'
> & {
  alt: string
  /** The box the picture is fitted into, in pixels. */
  height?: number
  src: string
  width?: number
}

/* The design system's `.vdm-dropzone__thumb`: a chequerboard under what may be transparent. Always
   light, since a dark drawing on a transparent ground would vanish on a dark one. */
const thumbStyle = css({
  background:
    'repeating-conic-gradient(var(--bg-tertiary) 0% 25%, var(--bg-primary) 0% 50%) 0 0 / 12px 12px',
  borderRadius: 'var(--radius-sm)',
  colorScheme: 'light',
  flex: '0 1 auto',
  minWidth: 0,
  objectFit: 'contain',
})

/**
 * The picture in a `DropZone`, of the file it holds or would replace, such as a stored signature. It
 * gives way to what stands beside it in a narrow zone, whole still. It stays without script too,
 * beside the browser's own chooser.
 */
export function DropZoneThumb(handle: Handle<DropZoneThumbProps>) {
  return () => {
    let { alt, height = 72, mix, src, width = 72, ...attributes } = handle.props
    return (
      <img
        {...attributes}
        alt={alt}
        data-drop-zone-thumb=""
        height={height}
        mix={[thumbStyle, mix]}
        src={src}
        width={width}
      />
    )
  }
}
