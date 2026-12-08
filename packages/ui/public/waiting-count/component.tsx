import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { WAITING_INK } from '../waiting-ink.ts'

/** Everything a `<span>` takes but a class, since the look is the count's own. */
export type WaitingCountProps = Omit<Props<'span'>, 'class'>

const countStyle = css(WAITING_INK)

/**
 * A count or a short phrase that waits for whoever reads it (_3_, _1 s chybou_). The words or the
 * place say what it is; the ink only marks it. Its attributes reach the `<span>`, a table cell's
 * `role` included.
 */
export function WaitingCount(handle: Handle<WaitingCountProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} mix={[countStyle, mix]} />
  }
}
