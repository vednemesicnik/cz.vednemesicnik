import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { ChipInput } from '../chip-input/component.tsx'
import { Field } from '../field/component.tsx'

export type ChipInputTextProps = Omit<
  Props<'input'>,
  | 'aria-activedescendant'
  | 'aria-autocomplete'
  | 'aria-controls'
  | 'aria-describedby'
  | 'aria-expanded'
  | 'aria-invalid'
  | 'class'
  | 'id'
  | 'role'
  | 'type'
>

/* The design system's `.vdm-chipinput__input`: as wide as the frame leaves it, at least 120 px. */
const textStyle = css({
  backgroundColor: 'transparent',
  border: 0,
  color: 'var(--text-primary)',
  flex: '1 1 120px',
  fontFamily: 'inherit',
  fontSize: 'var(--font-size-sm)',
  minWidth: '120px',
  outline: 0,
  padding: '3px 4px',

  '&::placeholder': { color: 'var(--text-tertiary)' },
})

/**
 * The text box of a `ChipInput`, the combobox itself: named by the `Field`'s label, described by
 * its error and hint, and pointing at the suggestions and the one the keyboard stands on. Its
 * other attributes reach the `<input>`, a `mix` included.
 */
export function ChipInputText(handle: Handle<ChipInputTextProps>) {
  return () => {
    let { controlId, describedBy, isInvalid, isRequired } = handle.context.get(Field)
    let { activeIndex, isOpen, listboxId, optionId } = handle.context.get(ChipInput)
    let { mix, ...attributes } = handle.props
    return (
      <input
        autocomplete="off"
        {...attributes}
        aria-activedescendant={isOpen && activeIndex !== null ? optionId(activeIndex) : undefined}
        aria-autocomplete="list"
        aria-controls={listboxId}
        aria-describedby={describedBy}
        aria-expanded={isOpen ? 'true' : 'false'}
        aria-invalid={isInvalid ? 'true' : undefined}
        aria-required={isRequired ? 'true' : undefined}
        data-chip-input-text=""
        id={controlId}
        mix={[textStyle, mix]}
        role="combobox"
        type="text"
      />
    )
  }
}
