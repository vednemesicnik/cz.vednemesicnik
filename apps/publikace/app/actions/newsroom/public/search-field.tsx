import type { Handle } from 'remix/component'
import { clientEntry, css, ref } from 'remix/component'

import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'

const fieldStyle = css({ flex: '1 1 240px', maxWidth: '420px', minWidth: 0 })

/**
 * The search over a list (`16a`), sent by Enter. An island only so that the field follows the
 * address: the runtime updates the page in place and leaves what was typed in an input it reuses,
 * so a cleared search would keep its old words.
 */
export const SearchField = clientEntry(
  import.meta.url,
  function SearchField(handle: Handle<{ label: string; placeholder: string; query: string }>) {
    let input: HTMLInputElement | null = null
    let shownQuery = handle.props.query

    return () => {
      let { label, placeholder, query } = handle.props
      if (query !== shownQuery) {
        shownQuery = query
        handle.queueTask(() => {
          if (input !== null) input.value = query
        })
      }
      return (
        <Field mix={fieldStyle}>
          <span class="vdm-sr-only">
            <FieldLabel>{label}</FieldLabel>
          </span>
          <FieldInput
            autocomplete="off"
            defaultValue={query}
            mix={ref((node) => {
              input = node as HTMLInputElement
            })}
            name="q"
            placeholder={placeholder}
            type="search"
          />
        </Field>
      )
    }
  },
)
