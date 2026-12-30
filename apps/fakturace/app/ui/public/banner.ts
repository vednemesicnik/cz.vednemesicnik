import { css } from 'remix/component'

/**
 * What a state that lasts looks like, wherever it is drawn.
 *
 * `9g` gives the banner to what **blocks** and stays blocking — offline, a failed send, a
 * refused act — as against the toast, which is for what left no trace.
 *
 * No margin: where it sits belongs to whoever draws it.
 */
export const bannerStyle = css({
  background: 'var(--color-warn-fill)',
  border: '1px solid var(--color-warn-line)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-warn-ink)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  padding: '12px 15px',
})
