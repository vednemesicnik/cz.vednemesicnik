/**
 * The name CSS ties a `PopoverPanel` to what it hangs under, where that stands outside its
 * `Popover`: the `⋯` of an `ActionMenu`, or a button of the app's own. Written out rather than left
 * to the browser's implicit anchor, since the button that opened the panel is not always the one it
 * hangs under: an item of a menu is gone once the menu closes.
 *
 * @param key The popover's id, or the `handle.id` of the menu it hangs under.
 */
export function popoverAnchor(key: string): string {
  return `--vdm-popover-${key.replaceAll(/[^\w-]/gu, '-')}`
}

/** The same for the popover's own `PopoverTrigger`, which goes before anything outside. */
export function popoverTriggerAnchor(key: string): string {
  return `${popoverAnchor(key)}-trigger`
}
