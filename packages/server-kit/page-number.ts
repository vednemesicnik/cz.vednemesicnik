/**
 * `?page=` as a page of a list: none is the first, and anything but a whole number from 1 is no
 * page, `null`. What a list does with that, and with a page past its last, is the app's to decide.
 */
export function pageNumberOf(value: string | null): number | null {
  if (value === null) return 1
  if (!/^[1-9][0-9]{0,5}$/.test(value)) return null
  return Number(value)
}
