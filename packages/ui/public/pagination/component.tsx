import type { Handle } from 'remix/component'
import { css } from 'remix/component'

export type PaginationProps = {
  /** The page shown, from 1. */
  current: number
  /** The address of a page; the caller keeps the rest of its query. */
  hrefOf: (page: number) => string
  /** How many pages there are; with one or none the pagination draws nothing. */
  pages: number
  /** `sm`, 36 px items, under a list in an app (`.vdm-pagination--sm`). */
  size?: 'md' | 'sm'
}

/* The design system's `.vdm-pagination` and `__list`, without the summary line. */
const listStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  fontFamily: 'var(--font-family)',
  fontSize: '15px',
  fontWeight: 'var(--font-weight-medium)',
  gap: '4px',
  justifyContent: 'center',
  listStyle: 'none',
  margin: 0,
  padding: 0,

  '[data-size="sm"] > &': { fontSize: 'var(--font-size-sm)' },
})

/* `__item`, with `--current`, `--step` and `--disabled` read from the element's own state. */
const itemStyle = css({
  alignItems: 'center',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'inline-flex',
  gap: '4px',
  height: '44px',
  justifyContent: 'center',
  minWidth: '44px',
  padding: '0 10px',
  textDecoration: 'none',
  transition: 'background-color var(--transition-fast)',
  whiteSpace: 'nowrap',

  '[data-size="sm"] &': { height: '36px', minWidth: '36px', padding: '0 8px' },
  '&:is(a):hover': { backgroundColor: 'var(--bg-tertiary)' },
  '&:focus-visible': { boxShadow: 'var(--focus-shadow)', outline: 'none' },
  '&[aria-current="page"]': {
    backgroundColor: 'var(--primary-hover)',
    color: 'var(--text-on-accent)',
  },
  '&[data-step]': { color: 'var(--link-strong)', padding: '0 14px' },
  '[data-size="sm"] &[data-step]': { padding: '0 8px' },
  '&[data-disabled]': { color: 'var(--text-tertiary)' },
})

const ellipsisStyle = css({
  color: 'var(--text-tertiary)',
  padding: '0 6px',
  userSelect: 'none',
})

/**
 * The first and the last page, the current with its neighbours, and an ellipsis for each gap of
 * two or more pages; a gap of one shows the page, which is no wider than the ellipsis.
 */
export function pageNumbers(current: number, pages: number): (number | 'gap')[] {
  let from = Math.max(2, current - 1)
  let to = Math.min(pages - 1, current + 1)
  if (from === 3) from = 2
  if (to === pages - 2) to = pages - 1

  let numbers: (number | 'gap')[] = [1]
  if (from > 2) numbers.push('gap')
  for (let page = from; page <= to; page += 1) numbers.push(page)
  if (to < pages - 1) numbers.push('gap')
  if (pages > 1) numbers.push(pages)
  return numbers
}

/**
 * The design system's `Pagination` over links: a `<nav>` named _Stránkování_ with the previous
 * step, the page numbers and the next step; the current page is `aria-current="page"`, and a step
 * at either end stays in place, dimmed, so the numbers never move.
 */
export function Pagination(handle: Handle<PaginationProps>) {
  return () => {
    let { current, hrefOf, pages, size = 'md' } = handle.props
    if (pages <= 1) return null

    return (
      <nav aria-label="Stránkování" data-size={size}>
        <ul mix={listStyle}>
          <li>
            {current > 1 ? (
              <a data-step="" href={hrefOf(current - 1)} mix={itemStyle} rel="prev">
                <span class="vdm-sr-only">Předchozí stránka</span>
                <span aria-hidden="true">‹</span>
              </a>
            ) : (
              <span data-disabled="" data-step="" mix={itemStyle}>
                <span class="vdm-sr-only">Předchozí stránka</span>
                <span aria-hidden="true">‹</span>
              </span>
            )}
          </li>
          {pageNumbers(current, pages).map((page) =>
            page === 'gap' ? (
              <li aria-hidden="true" mix={ellipsisStyle}>
                …
              </li>
            ) : (
              <li>
                {page === current ? (
                  <span aria-current="page" mix={itemStyle}>
                    <span class="vdm-sr-only">Stránka </span>
                    {page}
                  </span>
                ) : (
                  <a href={hrefOf(page)} mix={itemStyle}>
                    <span class="vdm-sr-only">Stránka </span>
                    {page}
                  </a>
                )}
              </li>
            ),
          )}
          <li>
            {current < pages ? (
              <a data-step="" href={hrefOf(current + 1)} mix={itemStyle} rel="next">
                <span class="vdm-sr-only">Další stránka</span>
                <span aria-hidden="true">›</span>
              </a>
            ) : (
              <span data-disabled="" data-step="" mix={itemStyle}>
                <span class="vdm-sr-only">Další stránka</span>
                <span aria-hidden="true">›</span>
              </span>
            )}
          </li>
        </ul>
      </nav>
    )
  }
}
