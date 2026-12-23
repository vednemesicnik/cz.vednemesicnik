import type { Handle, NavigationEvent } from 'remix/component'
import { clientEntry, ref } from 'remix/component'

import { FieldInput } from '../field-input/component.tsx'
import { FieldLabel } from '../field-label/component.tsx'
import { Field } from '../field/component.tsx'
import {
  canSearchWhileTyping,
  hasSearchWhileTypingMark,
  leaveOutBlank,
  SEARCH_PAUSE_MS,
} from '../search-form.ts'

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
  /** What the search found, which a screen reader hears once the list shows it. */
  resultText?: string
}

/**
 * The search over a list, inside its `GET` form. It is sent by Enter, and with
 * `SEARCH_WHILE_TYPING_MARK` on the form also after a pause in the typing, or at once when the
 * field is emptied.
 *
 * What is typed belongs to the person: the answer to the field's own search never writes into it.
 * Any other page change (a filter, a link that clears the search, a step in the history) does, so
 * that the field says what the address does. The runtime updates the page in place and leaves what
 * was typed in an input it reuses. What is typed while such a change is on its way is searched for
 * once it is over, since sending the form would stop it.
 */
export const SearchField = clientEntry(
  import.meta.url,
  function SearchField(handle: Handle<SearchFieldProps>) {
    let input: HTMLInputElement | null = null
    let pause: ReturnType<typeof setTimeout> | undefined
    let latest: Promise<AbortSignal> | null = null
    let isOtherChangeWaited = false
    let isTypedSinceChange = false
    let isResultSaid = false

    function sayResult(isSaid: boolean): void {
      if (isResultSaid === isSaid) return
      isResultSaid = isSaid
      handle.update()
    }

    function search(): void {
      /* `PageChangeWait` drops a repeat of the search on its way, whose answer is then the one waited for. */
      isTypedSinceChange = false
      input?.form?.requestSubmit()
    }

    function searchAfterPause(): void {
      clearTimeout(pause)
      let form = input?.form
      if (input === null || !form || isOtherChangeWaited) return
      if (!hasSearchWhileTypingMark(form) || !canSearchWhileTyping()) return
      if (input.value.trim() === '') search()
      else pause = setTimeout(search, SEARCH_PAUSE_MS)
    }

    /* A letter still being composed counts too: the keyboards of Android compose every word. */
    function followTyping(): void {
      isTypedSinceChange = true
      /* Emptied first, so that the same number is heard again after the next search. */
      sayResult(false)
      searchAfterPause()
    }

    function followPageChange(event: NavigationEvent): void {
      if (event.frameTarget !== undefined || event.finished === latest) return
      let finished = event.finished
      let isOwnSearch = input !== null && event.element === input.form
      latest = finished
      clearTimeout(pause)
      isOtherChangeWaited = !isOwnSearch
      isTypedSinceChange = false
      /* Only the field's own search is said: a filter's count is read from the filter itself. */
      sayResult(false)

      function settle(isChanged: boolean): void {
        if (latest !== finished || handle.signal.aborted) return
        isOtherChangeWaited = false
        if (isTypedSinceChange) {
          if (!isOwnSearch) searchAfterPause()
        } else if (isChanged) {
          if (isOwnSearch) sayResult(true)
          else if (input !== null) input.value = handle.props.query
        }
      }

      finished.then(
        (stopped) => settle(!stopped.aborted),
        () => settle(false),
      )
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('rmx:navigation', followPageChange, { signal: handle.signal })
      handle.signal.addEventListener('abort', () => clearTimeout(pause), { once: true })
    }

    return () => {
      let { hint, isFocused, isLabelShown, label, name, placeholder, query, resultText } =
        handle.props
      return (
        <>
          <Field hint={hint}>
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
              mix={ref((node, signal) => {
                input = node as HTMLInputElement
                input.addEventListener('input', followTyping, { signal })
                input.form?.addEventListener(
                  'formdata',
                  (event) => {
                    let form = event.currentTarget as HTMLFormElement
                    if (hasSearchWhileTypingMark(form)) leaveOutBlank(event.formData, name)
                  },
                  { signal },
                )
              })}
              name={name}
              placeholder={placeholder}
              type="search"
            />
          </Field>
          {resultText === undefined ? null : (
            <span class="vdm-sr-only" role="status">
              {isResultSaid ? resultText : null}
            </span>
          )}
        </>
      )
    }
  },
)
