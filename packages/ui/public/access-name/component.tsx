import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<span>` takes but a class, since the look is the name's own. */
export type AccessNameProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-access__name`, 14/500. */
const nameStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-medium)',
  lineHeight: 1.4,
})

/**
 * The name from Google, or the address in its place while none is known (`AccessAddress`), with
 * `AccessYou` after it on the person's own row.
 */
export function AccessName(handle: Handle<AccessNameProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} mix={[nameStyle, mix]} />
  }
}
