/**
 * The design system's `.vdm-waiting-count`: what waits for the person who looks at the screen, in
 * the attention ink, 600, tabular digits, at the size of the text around it. Spread into the
 * `css()` of each element that draws it, so `WaitingCount` and a `StateFilter` count that waits
 * share one declaration (gpu40miz).
 */
export const WAITING_INK = {
  color: 'var(--state-attention-text)',
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 'var(--font-weight-semibold)',
} as const
