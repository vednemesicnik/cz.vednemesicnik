import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<p>` takes but a class, since the look is the lead's own. */
export type PageLeadProps = Omit<Props<'p'>, 'class'>

/*
 * The design system's `.vdm-page-lead`: one look on every kind of page, 16/1.5 in the secondary
 * ink, at most the text measure even where the content under it fills the page. 16 px keeps that
 * measure under 80 characters a line and is the size of the fields under it on a link page, so it
 * reads as the page's introduction rather than a hint. The 8 px under the title is the page's,
 * which keeps the two in one block.
 */
const leadStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-regular)',
  lineHeight: 'var(--line-height-md)',
  margin: 0,
  maxWidth: 'var(--detail-main-width)',
  overflowWrap: 'anywhere',
  textWrap: 'pretty',
})

/**
 * The design system's `PageLead`: the one or two sentences under `PageTitle` that say what the
 * page is or what to do on it. Two sentences stay one lead.
 */
export function PageLead(handle: Handle<PageLeadProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <p {...attributes} mix={[leadStyle, mix]} />
  }
}
