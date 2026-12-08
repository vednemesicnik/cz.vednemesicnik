import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type UploadStatusProps = Omit<Props<'div'>, 'class'> & {
  /** What the file is doing, `Nahrává se`: the row's text and the progress bar's name. */
  label: string
}

const uploadStatusStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '6px',
  minWidth: 0,
})

const rowStyle = css({
  alignItems: 'baseline',
  color: 'var(--text-secondary)',
  display: 'flex',
  fontSize: 'var(--font-size-xs)',
  gap: '12px',
  justifyContent: 'space-between',
  lineHeight: 1.5,
})

const textStyle = css({
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
})

/* Windows high contrast drops background colours, so the track and its segment keep their own
   from the system's: CanvasText on Canvas. */
const trackStyle = css({
  background: 'var(--bg-tertiary)',
  borderRadius: 'var(--radius-full)',
  height: '4px',
  overflow: 'hidden',
  position: 'relative',
  '@media (forced-colors: active)': { background: 'Canvas', forcedColorAdjust: 'none' },
})

/* A segment that travels the track with no percentage: the upload's progress is not known. */
const barStyle = css({
  '@keyframes vdm-upload-status-slide': {
    from: { transform: 'translateX(-100%)' },
    to: { transform: 'translateX(334%)' },
  },
  animation: 'vdm-upload-status-slide 1.6s ease-in-out infinite',
  background: 'var(--primary)',
  borderRadius: 'inherit',
  bottom: 0,
  left: 0,
  position: 'absolute',
  top: 0,
  width: '30%',
  '@media (prefers-reduced-motion: reduce)': { animation: 'none', left: '35%' },
  '@media (forced-colors: active)': { background: 'CanvasText' },
})

/**
 * The design system's `UploadStatus`: a file on its way to the server, its `label` above a bar
 * whose segment travels with no percentage. The children stand at the row's end, the
 * `UploadStatusCancel` that stops it. The label is read once, as the progress bar's name; the
 * row's copy of it is hidden from screen readers.
 */
export function UploadStatus(handle: Handle<UploadStatusProps>) {
  return () => {
    let { children, label, mix, ...attributes } = handle.props
    return (
      <div {...attributes} data-upload-status="" mix={[uploadStatusStyle, mix]}>
        <div mix={rowStyle}>
          <span aria-hidden="true" mix={textStyle}>
            {label}
          </span>
          {children}
        </div>
        <div aria-label={label} mix={trackStyle} role="progressbar">
          <div mix={barStyle}></div>
        </div>
      </div>
    )
  }
}
