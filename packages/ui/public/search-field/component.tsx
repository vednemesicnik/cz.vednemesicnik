import type { Handle, NavigationEvent } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { FieldInput } from '../field-input/component.tsx'
import { FieldLabel } from '../field-label/component.tsx'
import { Field } from '../field/component.tsx'
import { IconSearch } from '../icon-search/component.tsx'
import { IconX } from '../icon-x/component.tsx'
import { PHONE } from '../page-column.ts'
import {
  canSearchWhileTyping,
  hasSearchWhileTypingMark,
  leaveOutBlank,
  SEARCH_PAUSE_MS,
} from '../search-form.ts'
import { tied } from '../typography.ts'

export type SearchFieldProps = {
  /** Under the label, in place of the placeholder. */
  hint?: string
  /** The page tells an emptied search from none, so it is sent as the empty parameter it is. */
  isBlankSent?: boolean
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

const CLEAR_LABEL = tied`Zrušit hledání`

/* The design system's `.vdm-field__search` with its icon, its input and its `__clear`. */
const boxStyle = css({ display: 'flex', position: 'relative' })

const iconStyle = css({
  color: 'var(--text-tertiary)',
  left: '12px',
  pointerEvents: 'none',
  position: 'absolute',
  top: '50%',
  transform: 'translateY(-50%)',
})

const searchInputStyle = css({
  appearance: 'none',
  flex: 1,
  minWidth: 0,
  paddingInline: '36px 40px',

  '&::-webkit-search-cancel-button': { appearance: 'none' },
  '&::-webkit-search-decoration': { appearance: 'none' },
  [PHONE]: { minHeight: '44px', paddingInlineEnd: '48px' },
})

const clearStyle = css({
  alignItems: 'center',
  backgroundColor: 'transparent',
  border: 0,
  borderRadius: 'var(--radius-full)',
  color: 'var(--text-secondary)',
  cursor: 'pointer',
  display: 'inline-flex',
  height: '32px',
  justifyContent: 'center',
  padding: 0,
  position: 'absolute',
  right: '5px',
  top: '50%',
  transform: 'translateY(-50%)',
  transition: 'background-color var(--transition-fast), box-shadow var(--transition-fast)',
  width: '32px',

  '&:hover': { backgroundColor: 'var(--bg-hover)', color: 'var(--text-primary)' },
  '&:focus-visible': { boxShadow: 'var(--focus-shadow)', outline: 'none' },
  [PHONE]: { height: '44px', right: 0, width: '44px' },
  /* Nothing to clear, or no script to do it. */
  'input:placeholder-shown + &': { display: 'none' },
  '@media (scripting: none)': { display: 'none' },
})

/**
 * The search over a list, inside its `GET` form. It is sent by Enter, and with
 * `SEARCH_WHILE_TYPING_MARK` on the form also after a pause in the typing, or at once when the
 * field is emptied. The cross at its end and Esc empty it, and the cross asks for the list whole in
 * every browser.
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

    function clear(): void {
      if (input === null) return
      input.value = ''
      input.focus()
      followTyping()
    }

    /* Where the list does not follow the typing, the press is what asks for it whole again. */
    function clearByPress(): void {
      clear()
      let form = input?.form
      if (!form || isOtherChangeWaited || canSearchWhileTyping()) return
      if (hasSearchWhileTypingMark(form)) search()
    }

    /* Taken from the dialog the field may stand in, which the next Esc closes. */
    function clearByEscape(event: KeyboardEvent): void {
      if (event.key !== 'Escape' || event.isComposing || input === null || input.value === '')
        return
      event.preventDefault()
      clear()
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
            <div mix={boxStyle}>
              <IconSearch mix={iconStyle} />
              <FieldInput
                autocomplete="off"
                autofocus={isFocused === true ? true : undefined}
                defaultValue={query}
                mix={[
                  searchInputStyle,
                  ref((node, signal) => {
                    input = node as HTMLInputElement
                    input.addEventListener('input', followTyping, { signal })
                    input.addEventListener('keydown', clearByEscape, { signal })
                    input.form?.addEventListener(
                      'formdata',
                      (event) => {
                        let form = event.currentTarget as HTMLFormElement
                        if (handle.props.isBlankSent !== true && hasSearchWhileTypingMark(form)) {
                          leaveOutBlank(event.formData, name)
                        }
                      },
                      { signal },
                    )
                  }),
                ]}
                name={name}
                /* A space where the caller gives none, so that `:placeholder-shown` tells an empty field. */
                placeholder={placeholder ?? ' '}
                type="search"
              />
              <button
                aria-label={CLEAR_LABEL}
                mix={[clearStyle, on('click', clearByPress)]}
                type="button"
              >
                <IconX />
              </button>
            </div>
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
