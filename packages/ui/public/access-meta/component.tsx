import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<span>` takes but a class, since the look is its own. */
export type AccessMetaProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-access__meta`, 13 px in the secondary ink. */
const metaStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.45,
})

/**
 * The quiet text under or beside a name in an `AccessRow`: the address with one fact about the
 * account, or a group's address. A sentence under a set value is `DetailRowText`.
 */
export function AccessMeta(handle: Handle<AccessMetaProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} mix={[metaStyle, mix]} />
  }
}
