import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything an `<hgroup>` takes but a class, since the look is the head's own. */
export type SettingsListHeadProps = Omit<Props<'hgroup'>, 'class'>

/* The design system's `.vdm-settings__listhead`. Its 8 px over the heading are a padding, as a
   component of the package has no outer margin; in the section's column the two look the same. */
const listHeadStyle = css({ display: 'flex', flexDirection: 'column', paddingTop: '8px' })

/**
 * The head of a list inside a section of `Settings`, for a section with more lists than one: an
 * `AccessHeading` and, where the list needs a word, its `AccessLead`. An `<hgroup>`, so nothing else
 * goes in.
 */
export function SettingsListHead(handle: Handle<SettingsListHeadProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <hgroup {...attributes} mix={[listHeadStyle, mix]} />
  }
}
