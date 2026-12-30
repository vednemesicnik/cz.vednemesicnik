import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { checkInputStyle } from '../check-input-style.ts'

export type SelectionCheckProps = Omit<
  Props<'input'>,
  'aria-label' | 'children' | 'class' | 'role' | 'type'
> & {
  /** What the box picks, for a screen reader: _Vybrat fakturu 20260014_. */
  label: string
}

/* A tap area of 40 px around the 16 px box, which moves nothing. */
const areaStyle = css({
  cursor: 'pointer',
  display: 'inline-flex',
  margin: '-12px',
  padding: '12px',
})

/**
 * The box that picks one row of a `Selection`. Its attributes reach the `<input>`: `name` and
 * `value`, and `form`, the id of the form the bar's actions send, since a row may hold forms of its
 * own.
 */
export function SelectionCheck(handle: Handle<SelectionCheckProps>) {
  return () => {
    let { label, mix, ...attributes } = handle.props
    return (
      <label mix={areaStyle}>
        <input
          {...attributes}
          aria-label={label}
          data-selection-check=""
          mix={[checkInputStyle, mix]}
          type="checkbox"
        />
      </label>
    )
  }
}
