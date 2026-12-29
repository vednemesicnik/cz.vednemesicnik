/**
 * Whether a key pressed on a select that is locked during a wait is refused. A key opens the list
 * or picks an option, except Tab, which leaves the select, and what belongs to the browser: a
 * shortcut and a function key other than F4, which opens the list.
 */
export function isRefusedByLockedSelect(
  press: Pick<KeyboardEvent, 'ctrlKey' | 'key' | 'metaKey'>,
): boolean {
  if (press.key === 'Tab' || press.ctrlKey || press.metaKey) return false
  return press.key === 'F4' || !/^F\d+$/.test(press.key)
}
