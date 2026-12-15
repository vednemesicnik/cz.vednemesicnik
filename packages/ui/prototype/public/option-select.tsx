import type { Handle, Props } from 'remix/component'

import { inputStyle } from '../../public/field-control-style.ts'
import { Field } from '../../public/field/component.tsx'

export type OptionSelectProps = Omit<Props<'select'>, 'children' | 'class' | 'id' | 'role'> & {
  options: readonly { label: string; value: string }[]
  selected: string
}

/** The browser's own select in a `Field`, which names it; the design system draws none. */
export function OptionSelect(handle: Handle<OptionSelectProps>) {
  return () => {
    let { controlId, describedBy } = handle.context.get(Field)
    let { mix, options, selected, ...attributes } = handle.props
    return (
      <select
        {...attributes}
        aria-describedby={describedBy}
        id={controlId}
        mix={[inputStyle, mix]}
        value={selected}
      >
        {options.map(({ label, value }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    )
  }
}
