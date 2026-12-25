import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RepeatedRowMoreProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-repeat__more`. */
const moreStyle = css({ gridColumn: '1 / -1' })

/** A line under a whole `RepeatedRow`, such as the names behind a count (`TallyWho`). */
export function RepeatedRowMore(handle: Handle<RepeatedRowMoreProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-repeated-row-more="" mix={[moreStyle, mix]} />
  }
}
