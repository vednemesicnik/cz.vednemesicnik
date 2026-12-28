import { css } from 'remix/component'

/**
 * The bands that open a customer tab's content.
 *
 * They live below the tabs, never above: a tab strip that moves according to how many
 * bands the tab happens to have is navigation that shifts under the cursor. The stack
 * has a fixed order — blocking state, then money, then plan and summary — so the same
 * fact is always in the same place across the three tabs.
 *
 * Here rather than in `customer-banners.tsx` because three files draw them: the shared
 * banners, the overview's overdue alert, and the recurrence tab's summary. A style with
 * a second consumer cannot stay private to the first one.
 */

/*
 * The bands differ only in tint, so the shape is written once and spread. Spread rather
 * than composed through `mix`: a band is a single element, and one class per band keeps
 * the rendered HTML exactly what it was when these lived in `customer-detail.tsx`.
 */
const band = {
  alignItems: 'center',
  borderRadius: 'var(--radius-md)',
  display: 'flex',
  fontSize: 'var(--font-size-xs)',
  gap: '14px',
  lineHeight: 'var(--line-height-xs)',
  marginBottom: '22px',
  padding: '12px 15px',
}

/** Something is wrong and costs money — an overdue balance. */
export const alertBandStyle = css({
  ...band,
  background: 'var(--color-danger-fill)',
  color: 'var(--color-danger-ink)',
})

/** Something blocks an action — the archive, or billing details that are not there yet. */
export const warningBandStyle = css({
  ...band,
  background: 'var(--color-warn-fill)',
  color: 'var(--color-warn-ink)',
})

/** Nothing is wrong; the band only reports where things stand. */
export const quietBandStyle = css({
  ...band,
  background: 'var(--color-neutral-100)',
  flexWrap: 'wrap',
})

/** The band's own button, pushed to the far end of the line. */
export const bandActionStyle = css({ marginLeft: 'auto', whiteSpace: 'nowrap' })
