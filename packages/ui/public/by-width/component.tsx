import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { PHONE } from '../page-column.ts'

export type ByWidthProps = {
  /** Below 768 px, such as a date in figures. */
  narrow: RemixNode
  /** From 768 px, such as a date in words. */
  wide: RemixNode
}

const wideStyle = css({ [PHONE]: { display: 'none' } })
const narrowStyle = css({ '@media (min-width: 768px)': { display: 'none' } })

/**
 * One thing written in two lengths. Both are served and the window shows one, a screen reader
 * included.
 */
export function ByWidth(handle: Handle<ByWidthProps>) {
  return () => (
    <>
      <span mix={wideStyle}>{handle.props.wide}</span>
      <span mix={narrowStyle}>{handle.props.narrow}</span>
    </>
  )
}
