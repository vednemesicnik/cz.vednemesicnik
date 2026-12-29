import { css } from 'remix/component'

/**
 * What a state that lasts looks like, wherever it is drawn.
 *
 * `9g` gives the banner to what **blocks** and stays blocking — offline, a failed send, a
 * refused act — as against the toast, which is for what left no trace. The screen puts it in
 * its content and the card puts it over its title; the box is the same either way, so it is
 * here rather than inside one of them.
 *
 * No margin: where it sits belongs to whoever draws it. The page spaces it off its head, the
 * card gets its gap from the column it stands in.
 *
 * In `public/` because one of those drawers is a browser module: the card's banner is drawn by
 * the region `public/question-dialog.tsx` holds, since a live region built together with its
 * text is announced unreliably. The asset server hands over only what sits inside a `public/`
 * directory, and the server imports in freely.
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
