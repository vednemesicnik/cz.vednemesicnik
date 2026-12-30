import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { TabularFigure } from '../tabular-figure/component.tsx'

export type MetricValueProps = Omit<Props<'dd'>, 'class'>

/* The design system's `.vdm-metric__value`, but for the digits, which `TabularFigure` sets. */
const valueStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-2xl)',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.15,
  margin: 0,
})

/** The figure of a `Metric`, with its unit: _116 400,00 Kč_. */
export function MetricValue(handle: Handle<MetricValueProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <dd {...attributes} mix={[valueStyle, mix]}>
        <TabularFigure>{children}</TabularFigure>
      </dd>
    )
  }
}
