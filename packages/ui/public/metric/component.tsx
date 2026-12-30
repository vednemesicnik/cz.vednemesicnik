import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type MetricProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-metric`. */
const metricStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '2px',
})

/** One figure of `Metrics`: its `MetricLabel`, `MetricValue` and, where it needs one, `MetricMeta`. */
export function Metric(handle: Handle<MetricProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} data-metric="" mix={[metricStyle, mix]} />
  }
}
