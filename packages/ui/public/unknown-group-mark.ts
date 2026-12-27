/**
 * What marks a note about one group that the membership service may not know. The page draws the note
 * hidden, and `UnknownGroupsCheck` shows it once the service has answered. A load reconciled into the
 * page keeps the live `hidden` until its own answer, so a note already shown does not blink.
 *
 * The key is the group's: the runtime pairs a list's rows by their place, and without it the shown
 * note of a removed group would stay as the next one's.
 */
export function unknownGroupMark(group: string) {
  return {
    'data-rmx-key': group,
    'data-rmx-preserve-attrs': 'hidden',
    'data-unknown-group': group,
    hidden: true,
  }
}
