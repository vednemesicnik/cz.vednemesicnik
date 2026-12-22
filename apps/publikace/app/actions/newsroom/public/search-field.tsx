import type { Handle } from 'remix/component'
import { clientEntry, css, ref } from 'remix/component'

import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'

const fieldStyle = css({ flex: '1 1 240px', maxWidth: '420px', minWidth: 0 })

export type SearchFieldProps = {
  /** Under the label, in place of the placeholder. */
  hint?: string
  isFocused?: boolean
  /** The label over the field, which otherwise only a screen reader hears. */
  isLabelShown?: boolean
  label: string
  /** The query parameter the search is sent under. */
  name: string
  placeholder?: string
  query: string
}

/**
 * The search over a list (`16a`) or over the people of a dialog (`16q`), sent by Enter. An island
 * only so that the field follows the address: the runtime updates the page in place and leaves what
 * was typed in an input it reuses, so a cleared search would keep its old words.
 */
export const SearchField = clientEntry(
  import.meta.url,
  function SearchField(handle: Handle<SearchFieldProps>) {
    let input: HTMLInputElement | null = null
    let shownQuery = handle.props.query

    return () => {
      let { hint, isFocused, isLabelShown, label, name, placeholder, query } = handle.props
      if (query !== shownQuery) {
        shownQuery = query
        handle.queueTask(() => {
          if (input !== null) input.value = query
        })
      }
      return (
        <Field hint={hint} mix={isLabelShown === true ? undefined : fieldStyle}>
          {isLabelShown === true ? (
            <FieldLabel>{label}</FieldLabel>
          ) : (
            <span class="vdm-sr-only">
              <FieldLabel>{label}</FieldLabel>
            </span>
          )}
          <FieldInput
            autocomplete="off"
            autofocus={isFocused === true ? true : undefined}
            defaultValue={query}
            mix={ref((node) => {
              input = node as HTMLInputElement
            })}
            name={name}
            placeholder={placeholder}
            type="search"
          />
        </Field>
      )
    }
  },
)
