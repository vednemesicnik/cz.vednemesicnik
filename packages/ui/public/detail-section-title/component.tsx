import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { DetailSection } from '../detail-section/component.tsx'

/** Everything an `<h2>` takes but a class, since the look is the heading's own. */
export type DetailSectionTitleProps = Omit<Props<'h2'>, 'class'> & {
  /** Only in a box of the page's own; in a `DetailSection` the section gives the id. */
  id?: string
  /** Focus lands on the heading, which stays where it was while the content under it changes. */
  isFocused?: boolean
}

/* The design system's `.vdm-detail-section__title`: 16/600 at every width, a clear step under the
   page title even on a phone and above the 14 px rows. It is as wide as its text, so the ring goes
   round the words (`34b`). */
const titleStyle = css({
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.4,
  margin: 0,
  minWidth: 0,
  textWrap: 'pretty',
  width: 'fit-content',

  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

/**
 * The `<h2>` of a section, which names its `DetailSection`, or of a box of the page's own, which
 * hands it an `id`. A count after it is a `HeadingCount`. Its attributes reach the `<h2>` as they
 * are, a `mix` included, which places it.
 */
export function DetailSectionTitle(handle: Handle<DetailSectionTitleProps>) {
  return () => {
    let { id, isFocused = false, mix, ...attributes } = handle.props
    let titleId = id ?? handle.context.get(DetailSection).titleId
    return isFocused ? (
      <h2 {...attributes} autofocus id={titleId} mix={[titleStyle, mix]} tabIndex={-1} />
    ) : (
      <h2 {...attributes} id={titleId} mix={[titleStyle, mix]} />
    )
  }
}
