import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { Popover } from '../popover/component.tsx'

export type PopoverTitleProps = Omit<Props<'h2'>, 'class' | 'id'>

/* The design system's `.vdm-popover__title`. */
const titleStyle = css({
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-semibold)',
  margin: 0,
})

/** The heading of a `PopoverPanel`, which names it. */
export function PopoverTitle(handle: Handle<PopoverTitleProps>) {
  return () => {
    let { titleId } = handle.context.get(Popover)
    let { mix, ...attributes } = handle.props
    return <h2 {...attributes} id={titleId} mix={[titleStyle, mix]} />
  }
}
