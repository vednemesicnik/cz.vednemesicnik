import type { Handle } from 'remix/component'
import { clientEntry, on, ref } from 'remix/component'

import { CharacterCount } from '../character-count/component.tsx'
import { FieldLabel } from '../field-label/component.tsx'
import { FieldTextarea } from '../field-textarea/component.tsx'
import { Field } from '../field/component.tsx'
import { keptLength } from '../kept-text.ts'

export type CountedTextareaProps = {
  /** Where the focus starts, as on a refused text. */
  autofocus?: boolean
  /** What the server draws into the field. */
  defaultValue: string
  error?: string
  /** What the text is for, before the count. */
  hint: string
  /** As `Field`'s. */
  id?: string
  isOptional?: boolean
  isRequired?: boolean
  label: string
  /** The most characters the app keeps, counted as `keptLength` counts them. */
  limit: number
  name: string
  rows: number
}

/**
 * A `Field` with a `FieldTextarea` of a limited length whose hint counts the characters as they are
 * typed. An island of its own, for a form the server draws; without the runtime the count stays
 * that of the text the server drew. It cuts nothing: the server refuses what is too long.
 */
export const CountedTextarea = clientEntry(
  import.meta.url,
  function CountedTextarea(handle: Handle<CountedTextareaProps>) {
    let length = keptLength(handle.props.defaultValue)

    function count(text: string): void {
      let next = keptLength(text)
      if (next === length) return
      length = next
      handle.update()
    }

    return () => {
      let {
        autofocus,
        defaultValue,
        error,
        hint,
        id,
        isOptional,
        isRequired,
        label,
        limit,
        name,
        rows,
      } = handle.props
      return (
        <Field
          error={error}
          hint={
            <CharacterCount length={length} limit={limit}>
              {hint}
            </CharacterCount>
          }
          id={id}
          isOptional={isOptional}
          isRequired={isRequired}
        >
          <FieldLabel>{label}</FieldLabel>
          <FieldTextarea
            autofocus={autofocus === true ? true : undefined}
            defaultValue={defaultValue}
            mix={[
              on<HTMLTextAreaElement, 'input'>('input', (event) => {
                count(event.currentTarget.value)
              }),
              /* What was typed before the runtime took the field over, or the browser gave back. */
              ref((node) => {
                queueMicrotask(() => count((node as HTMLTextAreaElement).value))
              }),
            ]}
            name={name}
            rows={rows}
          />
        </Field>
      )
    }
  },
)
