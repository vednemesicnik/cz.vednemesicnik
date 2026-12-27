/**
 * The design system's `.vdm-changed`: what just changed stands on a rounded slab until the next
 * load. Spread into the `css()` of each component that writes `data-changed`. The slab lies under
 * the content and stays off the row's lines or the block's frame, so neither they nor the content
 * move. `--changed-inset` says how far from each edge it stands, 4 px unless the component sets it,
 * and `--changed-radius` how round its corners are.
 *
 * The children are positioned to be painted over the slab, so the content has to stand in elements,
 * not as bare text. A `z-index` or an `isolation` here would do it too, but would close the row in a
 * stacking context, and its open `ActionMenu` would end up under the `⋯` of the rows below.
 */
export const CHANGE_SLAB = {
  '&[data-changed]': { position: 'relative' },
  '&[data-changed]::before': {
    backgroundColor: 'var(--bg-accent)',
    borderRadius: 'var(--changed-radius, var(--radius-lg))',
    content: '""',
    inset: 'var(--changed-inset, 4px)',
    pointerEvents: 'none',
    position: 'absolute',
  },
  /* A direct child sets no `position` of its own: its class and this one rank by which the page
     inserted first, whatever the weight. */
  ':where(&[data-changed]) > *': { position: 'relative' },
} as const
