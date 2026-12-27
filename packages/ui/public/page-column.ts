/*
 * The column a screen of the administrators draws its page in, beside the panel, as `.main` in
 * the canvases' `navrh.css` draws it (`11e`, `33a`). Plain style objects rather than a `css()`
 * mix, so an app adds its own rules to the same mix instead of stacking two whose order would
 * decide which wins.
 */

/** Below 768 px the panel gives way to the top bar (`11e`). */
export const PHONE = '@media (max-width: 767.98px)'

/** The page's padding and the gap between its blocks. */
export const PAGE = { bottom: 40, gap: 20, inline: 32 }
export const PHONE_PAGE = { bottom: 32, gap: 16, inline: 20 }

/**
 * The page stands centred beside the panel, its content at most the design system's admin page
 * width with the padding around it (`33a`); an area narrower than that it fills. `border-box`
 * keeps the padding inside the cap, and the full inline size keeps the auto margins from
 * shrinking a short page to its content.
 */
export const PAGE_COLUMN = {
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  gap: `${PAGE.gap}px`,
  inlineSize: '100%',
  marginInline: 'auto',
  maxInlineSize: `calc(var(--admin-page-max-width) + ${2 * PAGE.inline}px)`,
  minWidth: 0,
  padding: `28px ${PAGE.inline}px ${PAGE.bottom}px`,
  [PHONE]: {
    gap: `${PHONE_PAGE.gap}px`,
    padding: `20px ${PHONE_PAGE.inline}px ${PHONE_PAGE.bottom}px`,
  },
} as const

/**
 * `PAGE_COLUMN` for a page as wide as what it holds: at least the admin page with its padding,
 * as wide as its widest block beyond that, and at most the whole area beside the panel, centred
 * (Schůzky's `31a`, `31b`). A block that may grow sets its own `inline-size: fit-content`; every
 * other block keeps its own cap, since `fit-content` follows the widest one.
 */
export const GROWING_PAGE_COLUMN = {
  ...PAGE_COLUMN,
  inlineSize: 'fit-content',
  maxInlineSize: '100%',
  minInlineSize: `min(100%, calc(var(--admin-page-max-width) + ${2 * PAGE.inline}px))`,
} as const

/** `PAGE_COLUMN` for a page that takes the whole area beside the panel, a `Board`'s (`11a`). */
export const WIDE_PAGE_COLUMN = { ...PAGE_COLUMN, maxInlineSize: 'none' } as const
