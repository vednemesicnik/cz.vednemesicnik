import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type ProseProps = Omit<Props<'div'>, 'class'>

/*
 * The design system's `.vdm-prose`: text a person wrote to be read, at 16/1.65 in a measure of
 * 680 px, 16 px between blocks and more above a heading than under it. Its children are bare
 * elements, the headings, paragraphs, lists, links and tables a renderer writes, so each is drawn
 * here through a selector rather than a component of its own.
 *
 * `pre` wraps its lines: the design system draws no code, and a long line would otherwise widen the
 * page, which the prose never does (a wide table scrolls in its `ProseTable` instead).
 */
const proseStyle = css({
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  lineHeight: 1.65,
  maxWidth: '680px',
  overflowWrap: 'break-word',

  '& > *': { margin: 0 },
  '& > * + *': { marginTop: '16px' },
  '& p, & li': { textWrap: 'pretty' },
  '& h2': {
    fontSize: 'var(--font-size-xl)',
    fontWeight: 'var(--font-weight-semibold)',
    lineHeight: 1.35,
    textWrap: 'pretty',
  },
  '& h3': {
    fontSize: 'var(--font-size-lg)',
    fontWeight: 'var(--font-weight-semibold)',
    lineHeight: 1.4,
    textWrap: 'pretty',
  },
  '& > * + h2': { marginTop: '36px' },
  '& > * + h3': { marginTop: '28px' },
  '& > h2 + *, & > h3 + *': { marginTop: '8px' },
  '& ul, & ol': { paddingLeft: '1.5em' },
  '& li + li': { marginTop: '6px' },
  '& strong': { fontWeight: 'var(--font-weight-semibold)' },
  /* `box-decoration-break` closes the ring on each line of a link that wraps. It stands without
     focus too: set on focus alone, it makes Safari break the paragraph's lines anew. */
  '& a': {
    boxDecorationBreak: 'clone',
    color: 'var(--link-strong)',
    fontWeight: 'var(--font-weight-medium)',
    textDecoration: 'underline',
    textUnderlineOffset: '2px',
    WebkitBoxDecorationBreak: 'clone',
  },
  '& a:hover': { textDecorationThickness: '2px' },
  '& a:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
  '& :where(strong, b, h2, h3) a': { fontWeight: 'inherit' },
  '& table': {
    borderCollapse: 'collapse',
    fontSize: 'var(--font-size-sm)',
    lineHeight: 1.5,
    width: '100%',
  },
  '& th, & td': {
    borderBottom: '1px solid var(--border)',
    padding: '8px 12px',
    textAlign: 'start',
    verticalAlign: 'top',
  },
  '& th:first-child, & td:first-child': { paddingLeft: 0 },
  /* A column's alignment, which Markdown writes as `align` on its cells: the rule above would
     outrank the attribute's own presentational hint. */
  '& :is(th, td)[align="left"]': { textAlign: 'left' },
  '& :is(th, td)[align="center"]': { textAlign: 'center' },
  '& :is(th, td)[align="right"]': { textAlign: 'right' },
  '& th': {
    borderBottomColor: 'var(--border-hover)',
    color: 'var(--text-secondary)',
    fontWeight: 'var(--font-weight-semibold)',
  },
  '& pre': { whiteSpace: 'pre-wrap' },
})

/**
 * The design system's `Prose`: the text of a guide or a page of rules, whose children are the bare
 * elements a renderer writes, a wide table in a `ProseTable`. The same look behind a sign-in and on
 * a public page. Its attributes reach the `<div>` as they are, a `mix` included.
 */
export function Prose(handle: Handle<ProseProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-prose="" mix={[proseStyle, mix]} />
  }
}
