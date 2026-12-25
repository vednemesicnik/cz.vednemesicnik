import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type CalloutListProps = Omit<Props<'ul'>, 'class'>

/*
 * The design system's `.vdm-callout__list`. Its items and a bare `<a>` in one are drawn here; a
 * `Link` takes the callout's colour through its own rule. Under a group's lead it keeps the
 * items' 2 px step, so the lead reads as one of them. A link stays inline and has a closed ring on
 * each of its lines, so focus never reflows the sentence it is in (`34b`).
 */
const listStyle = css({
  margin: '6px 0 0',
  paddingLeft: '18px',

  '& > li + li': { marginTop: '2px' },
  '& a': { color: 'inherit', textDecoration: 'underline', textUnderlineOffset: '2px' },
  '& a:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxDecorationBreak: 'clone',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
    WebkitBoxDecorationBreak: 'clone',
  },
  '[data-callout-group] + &': { marginTop: '2px' },
})

/**
 * A list in a `Callout`: an error summary whose every item is a link to its field, or the
 * things elsewhere that a step needs mended. The items are bare `<li>`, a link in one a bare
 * `<a>` or a `Link`. Under a `CalloutGroup` it lists that place's things. Its attributes reach
 * the `<ul>` as they are, a `mix` included.
 */
export function CalloutList(handle: Handle<CalloutListProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <ul {...attributes} data-callout-list="" mix={[listStyle, mix]} />
  }
}
