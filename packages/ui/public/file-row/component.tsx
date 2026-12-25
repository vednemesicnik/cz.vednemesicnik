import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type FileRowProps = {
  /** The one action, a small ghost `Button` or `ButtonLink`. */
  children?: RemixNode
  /** A stored file among other facts, in place of one just chosen: only as tall as its text. */
  isRecord?: boolean
  /** What is known of the file beside its name, such as its size. */
  meta: string
  name: string
  /** A small picture of the file, for one the browser can draw. */
  thumbnail?: { alt: string; src: string }
}

/* The design system's `.vdm-file`: as tall as the `DropZone` it takes the place of, so choosing a
   file moves nothing under it. */
const rowStyle = css({
  alignItems: 'center',
  background: 'var(--bg-primary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'flex',
  fontFamily: 'var(--font-family)',
  gap: '14px',
  minHeight: '96px',
  padding: '11px 16px',

  '& > button, & > a': { flex: 'none' },

  '&[data-record]': { flexWrap: 'wrap', minHeight: 0 },
  '&[data-record] > [data-file-row-text]': { flexBasis: '200px' },
})

const thumbnailStyle = css({
  background: 'var(--bg-tertiary)',
  borderRadius: 'var(--radius-sm)',
  flex: 'none',
  height: '72px',
  objectFit: 'contain',
  width: '72px',
})

const textStyle = css({
  display: 'flex',
  flex: '1 1 0',
  flexDirection: 'column',
  gap: '2px',
  minWidth: 0,
})

const nameStyle = css({
  fontSize: '15px',
  fontWeight: 'var(--font-weight-medium)',
  lineHeight: 1.4,
  overflowWrap: 'anywhere',
})

const metaStyle = css({ color: 'var(--text-secondary)', fontSize: '13px', lineHeight: 1.5 })

/** One file by its name and size, with its picture and the one thing to do with it. */
export function FileRow(handle: Handle<FileRowProps>) {
  return () => {
    let { children, isRecord = false, meta, name, thumbnail } = handle.props
    return (
      <div data-file-row="" data-record={isRecord ? '' : undefined} mix={rowStyle}>
        {thumbnail === undefined ? null : (
          <img alt={thumbnail.alt} mix={thumbnailStyle} src={thumbnail.src} />
        )}
        <div data-file-row-text="" mix={textStyle}>
          <span mix={nameStyle}>{name}</span>
          <span mix={metaStyle}>{meta}</span>
        </div>
        {children}
      </div>
    )
  }
}
