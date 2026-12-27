import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything an `<h1>` takes but a class, since the look is the title's own. */
export type PageTitleProps = Omit<Props<'h1'>, 'class'> & {
  /**
   * Focus lands on the title where the page arrives after a step whose subject is gone, so it
   * lands on the heading rather than nowhere (`12w`).
   */
  isFocused?: boolean
}

/*
 * The design system's `.vdm-page-title` (kh6gf6k6): the `--page-title-*` tokens, no gradient. In a
 * `ListHeader` it may shrink beside the header's action; in a `DetailHeader` it takes at most the
 * rest of the row, so the state beside it keeps its place. A word without a space breaks anywhere,
 * since a title may be a name somebody typed. It is as wide as its text, so the ring goes round
 * the words (`16y`).
 */
const titleStyle = css({
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--page-title-font-size)',
  fontWeight: 'var(--page-title-font-weight)',
  letterSpacing: 'var(--page-title-letter-spacing)',
  lineHeight: 'var(--page-title-line-height)',
  margin: 0,
  overflowWrap: 'anywhere',
  textWrap: 'pretty',
  width: 'fit-content',

  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
  '[data-list-header] > &': { minWidth: 0 },
  '[data-detail-header] > &': {
    flex: '0 1 auto',
    marginInlineEnd: 'auto',
    minWidth: 0,
  },
})

/**
 * The design system's `PageTitle`: the `<h1>` of every working screen, of a list, a detail, a form
 * and a shared link's page. Its attributes reach the `<h1>` as they are, a `mix` included, which
 * places it and sets nothing the title's own style sets.
 */
export function PageTitle(handle: Handle<PageTitleProps>) {
  return () => {
    let { isFocused = false, mix, ...attributes } = handle.props
    return isFocused ? (
      <h1 {...attributes} autofocus mix={[titleStyle, mix]} tabIndex={-1} />
    ) : (
      <h1 {...attributes} mix={[titleStyle, mix]} />
    )
  }
}
