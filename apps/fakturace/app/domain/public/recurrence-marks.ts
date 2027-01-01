/** A mark in a description of a standing order's item: every invoice puts its own time in its place. */
export type RecurrenceMark = 'ctvrtleti' | 'mesic' | 'obdobi' | 'rok'

/** What each mark stands for on one invoice: `mesic` is _srpen_. */
export type MarkValues = Record<RecurrenceMark, string>

/** In the order they are offered. */
export const RECURRENCE_MARKS: readonly RecurrenceMark[] = ['mesic', 'rok', 'ctvrtleti', 'obdobi']

export function isRecurrenceMark(value: string): value is RecurrenceMark {
  return (RECURRENCE_MARKS as readonly string[]).includes(value)
}

export function hasMark(description: string): boolean {
  return RECURRENCE_MARKS.some((mark) => description.includes(`{${mark}}`))
}
