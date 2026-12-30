import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { TabularFigure } from '../tabular-figure/component.tsx'

export type SelectionBarSumProps = { children?: RemixNode }

/* The design system's `.vdm-selectionbar__sum`, but for the digits, which `TabularFigure` sets. */
const sumStyle = css({ color: 'var(--link-strong)' })

/** What the picked rows add up to, after the count: _· 116 400,00 Kč_. */
export function SelectionBarSum(handle: Handle<SelectionBarSumProps>) {
  return () => (
    <TabularFigure mix={sumStyle}>
      <span aria-hidden="true">· </span>
      {handle.props.children}
    </TabularFigure>
  )
}
