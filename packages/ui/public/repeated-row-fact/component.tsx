import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type RepeatedRowFactProps = Omit<Props<'div'>, 'class'> & {
  /** Only a script fills it, so without one its place is gone. */
  needsScript?: boolean
}

/* The design system's `.vdm-repeat__fact`: as tall as the fields beside it, or a line under them
   in a narrow list, whatever it holds. */
const factStyle = css({
  '[data-repeated-row] > &': { alignItems: 'center', display: 'grid', minHeight: '44px' },
  '@container repeated-rows (width < 635px)': {
    '[data-repeated-row] > &': { gridColumn: '1 / -1', minHeight: '32px' },
    '[data-repeated-rows-columns] > &': { display: 'none' },
  },
  '@media (scripting: none)': {
    ':is([data-repeated-row], [data-repeated-rows-columns]) > &[data-needs-script]': {
      display: 'none',
    },
  },
})

/**
 * What the page says of a `RepeatedRow` beside its fields, the value the rows are compared by. In
 * `RepeatedRowsColumns` it is that column's name, which a narrow list leaves out.
 */
export function RepeatedRowFact(handle: Handle<RepeatedRowFactProps>) {
  return () => {
    let { mix, needsScript = false, ...attributes } = handle.props
    return (
      <div
        {...attributes}
        data-needs-script={needsScript ? '' : undefined}
        data-repeated-row-fact=""
        mix={[factStyle, mix]}
      />
    )
  }
}
