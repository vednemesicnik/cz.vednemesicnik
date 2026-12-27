/** Holds the group's address on its note, where `UnknownGroupsCheck` looks for it. */
export const UNKNOWN_GROUP_ATTRIBUTE = 'data-unknown-group'

/**
 * What marks a note about one group that the membership service may not know. The page draws the note
 * hidden, and `UnknownGroupsCheck` shows it once the service has answered. A load reconciled into the
 * page keeps the live `hidden` until its own answer, so a note already shown does not blink.
 *
 * The key is the group's, so that another address in the same place starts with its note hidden. In
 * a list the row takes a key too: without one the runtime pairs rows by their place, and removing a
 * group would hide the notes under the ones after it until the next answer.
 */
export function unknownGroupMark(group: string) {
  return {
    'data-rmx-key': group,
    'data-rmx-preserve-attrs': 'hidden',
    [UNKNOWN_GROUP_ATTRIBUTE]: group,
    hidden: true,
  }
}
