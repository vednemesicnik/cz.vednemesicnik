import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type CalloutGroupProps = Omit<Props<'p'>, 'class'>

/* The design system's `.vdm-callout__group`: 6 px under the title like a list, 10 px under the
   previous place's list. */
const groupStyle = css({
  margin: '6px 0 0',

  '[data-callout-list] + &': { marginTop: '10px' },
})

/**
 * The lead line of one place in a `Callout` that lists things in several places, such as
 * folders; its things follow in a `CalloutList`. Its attributes reach the `<p>` as they are, a
 * `mix` included.
 */
export function CalloutGroup(handle: Handle<CalloutGroupProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <p {...attributes} data-callout-group="" mix={[groupStyle, mix]} />
  }
}
