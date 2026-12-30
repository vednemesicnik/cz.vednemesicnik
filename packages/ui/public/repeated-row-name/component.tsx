import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { Field } from '../field/component.tsx'

export type RepeatedRowNameProps = Omit<Props<'label'>, 'class' | 'for'>

/* The design system's `.vdm-repeat__name`: hidden from the eye while the columns' names stand
   above the first row. */
const nameStyle = css({
  clipPath: 'inset(50%)',
  height: '1px',
  overflow: 'hidden',
  position: 'absolute',
  whiteSpace: 'nowrap',
  width: '1px',
  '@container repeated-rows (width < 635px)': {
    '[data-repeated-rows][data-named] &': {
      clipPath: 'none',
      color: 'var(--text-secondary)',
      fontFamily: 'var(--font-family)',
      fontSize: 'var(--font-size-xs)',
      fontWeight: 'var(--font-weight-medium)',
      height: 'auto',
      lineHeight: '16px',
      overflow: 'visible',
      position: 'static',
      whiteSpace: 'normal',
      width: 'auto',
    },
  },
})

/**
 * The column's name over a `Field` of `RepeatedRows` that are `isNamed`, seen only where the list
 * is narrow. A screen reader is spared it, as it is the names above the rows: the control has an
 * `aria-label` that says its row too and starts with the same word (_Popis 2. předmětu_).
 */
export function RepeatedRowName(handle: Handle<RepeatedRowNameProps>) {
  return () => {
    let { controlId } = handle.context.get(Field)
    let { mix, ...attributes } = handle.props
    return (
      <label
        {...attributes}
        aria-hidden="true"
        data-repeated-row-name=""
        for={controlId}
        mix={[nameStyle, mix]}
      />
    )
  }
}
