import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type UploadStatusCancelProps = Omit<Props<'button'>, 'class' | 'type'>

/* A button drawn as a link, with a tap area beyond its text on a phone. */
const cancelStyle = css({
  background: 'none',
  border: 0,
  color: 'var(--link-strong)',
  cursor: 'pointer',
  flex: 'none',
  font: 'inherit',
  fontWeight: 'var(--font-weight-medium)',
  padding: 0,
  position: 'relative',
  textDecoration: 'underline',
  textUnderlineOffset: '2px',
  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 0,
  },
  '@media (max-width: 767px)': {
    '&::after': { content: '""', inset: '-13px -10px', position: 'absolute' },
  },
})

/**
 * The `Zrušit` at the end of an `UploadStatus`'s row: a `<button type="button">` that stops the
 * upload. Its other attributes reach the element as they are (`aria-label` naming the file,
 * `data-*`, a `mix` with an island's `on()`).
 */
export function UploadStatusCancel(handle: Handle<UploadStatusCancelProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <button {...attributes} mix={[cancelStyle, mix]} type="button" />
  }
}
