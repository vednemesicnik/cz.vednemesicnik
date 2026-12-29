/**
 * The name CSS ties a `PopoverPanel` to its trigger by. Written out rather than left to the
 * browser's implicit anchor, since the button that opened the panel is not always the one it hangs
 * under: an item of an `ActionMenu` is gone once the menu closes.
 *
 * @param key The popover's id, or the `handle.id` of the menu it hangs under.
 */
export function popoverAnchor(key: string): string {
  return `--vdm-popover-${key.replaceAll(/[^\w-]/gu, '-')}`
}
