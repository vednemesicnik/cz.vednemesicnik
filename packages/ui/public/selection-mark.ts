/** Marks a row's box of a `Selection`, which `SelectionCheck` draws. */
export const SELECTION_CHECK_ATTRIBUTE = 'data-selection-check'

/** The `Selection` around the element, while at least one of its rows is picked. */
export const PICKED_SELECTION = `[data-selection]:has([${SELECTION_CHECK_ATTRIBUTE}]:checked)`
