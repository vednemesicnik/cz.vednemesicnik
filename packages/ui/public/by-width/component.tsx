import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { PHONE } from '../page-column.ts'

export type ByWidthProps = {
  /** The two are blocks, such as a `Table` and its `PhoneList`, so each stands in a `<div>`. */
  isBlock?: boolean
  /** Below 768 px, such as a date in figures. */
  narrow: RemixNode
  /** From 768 px, such as a date in words. */
  wide: RemixNode
}

const wideStyle = css({ [PHONE]: { display: 'none' } })
const narrowStyle = css({ '@media (min-width: 768px)': { display: 'none' } })

/**
 * One thing written in two lengths, or drawn in two shapes. Both are served and the window shows
 * one, a screen reader included.
 */
export function ByWidth(handle: Handle<ByWidthProps>) {
  return () => {
    let { isBlock = false, narrow, wide } = handle.props
    return isBlock ? (
      <>
        <div mix={wideStyle}>{wide}</div>
        <div mix={narrowStyle}>{narrow}</div>
      </>
    ) : (
      <>
        <span mix={wideStyle}>{wide}</span>
        <span mix={narrowStyle}>{narrow}</span>
      </>
    )
  }
}
