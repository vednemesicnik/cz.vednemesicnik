import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<p>` takes but a class, since the look is the lead's own. */
export type AccessLeadProps = Omit<Props<'p'>, 'class'>

/* The design system's `.vdm-access__lead`, 2 px under the heading it follows. */
const leadStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.5,
  margin: 0,
  textWrap: 'pretty',

  '[data-access-heading] + &': { marginTop: '2px' },
})

/** The one sentence under an `AccessHeading` about what its list means. */
export function AccessLead(handle: Handle<AccessLeadProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <p {...attributes} mix={[leadStyle, mix]} />
  }
}
