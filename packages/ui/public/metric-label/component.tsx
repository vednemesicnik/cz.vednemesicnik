import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type MetricLabelProps = Omit<Props<'dt'>, 'class'>

/* The design system's `.vdm-metric__label`. */
const labelStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

/** What the figure of a `Metric` counts, and over what time: _Zaplaceno v červenci_. */
export function MetricLabel(handle: Handle<MetricLabelProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <dt {...attributes} mix={[labelStyle, mix]} />
  }
}
