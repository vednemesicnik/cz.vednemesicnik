import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything an `<h2>` takes but a class, since the look is the heading's own. */
export type DetailSectionTitleProps = Omit<Props<'h2'>, 'class'> & {
  /** Focus lands on the heading, which stays where it was while the content under it changes. */
  isFocused?: boolean
}

/* The design system's `.vdm-detail-section__title`: 16/600 at every width (gpu40miz). */
const titleStyle = css({
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.4,
  margin: 0,
  minWidth: 0,
  textWrap: 'pretty',
})

/**
 * The `<h2>` of a section, in a `DetailSection` or in a box of the page's own. A count after it is
 * a `HeadingCount`. Its attributes reach the `<h2>` as they are, a `mix` included, which places it.
 */
export function DetailSectionTitle(handle: Handle<DetailSectionTitleProps>) {
  return () => {
    let { isFocused = false, mix, ...attributes } = handle.props
    return isFocused ? (
      <h2 {...attributes} autofocus mix={[titleStyle, mix]} tabIndex={-1} />
    ) : (
      <h2 {...attributes} mix={[titleStyle, mix]} />
    )
  }
}
