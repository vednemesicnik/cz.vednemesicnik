const WHILE_TYPING_ATTRIBUTE = 'data-search-while-typing'

/**
 * Spread onto the `GET` form of a `SearchField` whose list follows the typing. By Enter as by a
 * pause, a search then replaces the page's step in the history, so Back leaves the list rather
 * than returning the letters before, and neither the focus nor the window moves.
 */
export const SEARCH_WHILE_TYPING_MARK = {
  [WHILE_TYPING_ATTRIBUTE]: '',
  'data-rmx-history': 'replace',
  'data-rmx-reset-focus': 'false',
  'data-rmx-reset-scroll': 'false',
} as const

/** How long after the last letter the list is asked for, as in the web's administration. */
export const SEARCH_PAUSE_MS = 300

/**
 * Whether `form` searches while it is typed into. Only where the runtime changes the page in
 * place, which it does under this same condition: elsewhere each pause would load a whole page and
 * take the focus from the field, so the search waits for Enter.
 */
export function isSearchedWhileTyping(form: HTMLFormElement): boolean {
  return (
    form.hasAttribute(WHILE_TYPING_ATTRIBUTE) &&
    typeof NavigateEvent !== 'undefined' &&
    'sourceElement' in NavigateEvent.prototype
  )
}

/** Leaves a blank search out of what the form sends, so the address of the whole list is clean. */
export function leaveOutBlank(formData: FormData, name: string): void {
  let value = formData.get(name)
  if (typeof value === 'string' && value.trim() === '') formData.delete(name)
}
