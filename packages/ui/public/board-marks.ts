/*
 * What a script that drags the cards of a `Board` says about them, written as attributes that the
 * board's components read: the script states what is going on and draws nothing of it itself.
 */

/** On the `Board`, from the moment a card is lifted until it is let go. */
export const BOARD_DRAGGING_ATTRIBUTE = 'data-dragging'

/** On the `Board`, from the drop to its answer: no other card can be dragged meanwhile. */
export const BOARD_SAVING_ATTRIBUTE = 'data-saving'

/** On the `BoardColumn` under the pointer: whether it takes the card. */
export const COLUMN_DROP_ATTRIBUTE = 'data-drop'
export type ColumnDrop = 'refusing' | 'target'

/** On a `BoardColumn` where the card would land first: the line stands right under its head. */
export const COLUMN_LANDS_FIRST_ATTRIBUTE = 'data-lands-first'

/** On a `BoardColumn` whose drop takes a while to save: the wait line runs along its top edge. */
export const COLUMN_WAITING_ATTRIBUTE = 'data-waiting'

/** On the `<li>` of a `BoardList` the card would land right after. */
export const LANDS_AFTER_ATTRIBUTE = 'data-lands-after'

/** On the `TaskCard` that follows the pointer. */
export const CARD_LIFTED_ATTRIBUTE = 'data-lifted'

/** On the `TaskCard` that stands, faded, where the lifted one was taken from. */
export const CARD_AWAY_ATTRIBUTE = 'data-away'
