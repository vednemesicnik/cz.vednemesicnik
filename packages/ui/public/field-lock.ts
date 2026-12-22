export type FieldLock = { 'data-locked'?: ''; readOnly?: boolean }

/**
 * The attributes a field is locked with: read-only, and `data-locked` for the look. An attribute
 * that does not apply is left out, never given as `undefined`: the runtime removes such a one from
 * the element at every redraw, and with it the lock `PendingSubmit` put there from outside, when an
 * island redraws its fields during the wait.
 */
export function fieldLock(isLocked: boolean | undefined, readOnly: boolean | undefined): FieldLock {
  if (isLocked === true) return { 'data-locked': '', readOnly: true }
  return readOnly === undefined ? {} : { readOnly }
}
