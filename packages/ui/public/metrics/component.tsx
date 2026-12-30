import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type MetricsProps = Omit<Props<'dl'>, 'class'>

/* The design system's `.vdm-metrics`. */
const metricsStyle = css({ display: 'flex', flexWrap: 'wrap', gap: '16px 44px', margin: 0 })

/**
 * The figures over a list or an overview, each a `Metric`: no card, no frame and no change in per
 * cent, and at most two of them side by side. A `<dl>`, whose attributes reach it as they are.
 */
export function Metrics(handle: Handle<MetricsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <dl {...attributes} data-metrics="" mix={[metricsStyle, mix]} />
  }
}
