import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { DetailCard } from '../detail-card/component.tsx'

const titleStyle = css({
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-xs)',
  margin: '0 0 12px',
})

export type DetailCardTitleProps = {
  children?: RemixNode
}

/**
 * The heading that names a `DetailCard`, carrying the id the card points `aria-labelledby` at.
 *
 * There is no id to read outside one.
 */
export function DetailCardTitle(handle: Handle<DetailCardTitleProps>) {
  return () => {
    let { titleId } = handle.context.get(DetailCard)

    return (
      <h2 id={titleId} mix={titleStyle}>
        {handle.props.children}
      </h2>
    )
  }
}
