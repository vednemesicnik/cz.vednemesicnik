import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type MetricMetaProps = Omit<Props<'dd'>, 'class'>

/* The design system's `.vdm-metric__meta`. */
const metaStyle = css({
  color: 'var(--text-tertiary)',
  fontSize: 'var(--font-size-xs)',
  margin: 0,
})

/** What stands under the figure of a `Metric`, such as how many records it adds up. */
export function MetricMeta(handle: Handle<MetricMetaProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <dd {...attributes} mix={[metaStyle, mix]} />
  }
}
