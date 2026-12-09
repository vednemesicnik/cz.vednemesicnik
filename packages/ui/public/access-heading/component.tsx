import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything an `<h3>` takes but a class, since the look is the heading's own. */
export type AccessHeadingProps = Omit<Props<'h3'>, 'class'>

/* The design system's `.vdm-access__heading`, 14/600. */
const headingStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.4,
  margin: 0,
})

/** The name of one access list in a part of Settings (_Skupiny Google_, _Správci_). */
export function AccessHeading(handle: Handle<AccessHeadingProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <h3 {...attributes} data-access-heading="" mix={[headingStyle, mix]} />
  }
}
