import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RepeatedRowWideProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-repeat__wide`: up to the track of the cross. */
const wideStyle = css({
  '@container repeated-rows (width < 635px)': {
    '[data-repeated-rows][data-named] &': { gridColumn: '1 / -2' },
  },
})

/**
 * The `Field` of a `RepeatedRow` that takes the row's whole width where the list is narrow, the
 * other fields under it. It stands first in the row, in `RepeatedRows` that are `isNamed`.
 */
export function RepeatedRowWide(handle: Handle<RepeatedRowWideProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-repeated-row-wide="" mix={[wideStyle, mix]} />
  }
}
