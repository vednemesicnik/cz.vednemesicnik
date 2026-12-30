/*
 * The fields of Settings whose changes are recorded, as `settings_changes.field` names them
 * (`architecture.md` § Data model).
 */

/** An administrator added or removed. */
export const ADMINISTRATOR_FIELD = 'administrator'
/** The app's Google account, recorded when it is connected. */
export const ACCOUNT_FIELD = 'app-account'
/** The association's calendar, whose values `recordedCalendar()` writes. */
export const CALENDAR_FIELD = 'calendar'
/** A group whose members may be invited together, added or removed. */
export const INVITABLE_GROUP_FIELD = 'invitable-group'
/** A group whose members may create meetings, added or removed. */
export const ORGANISER_GROUP_FIELD = 'organiser-group'

export type SettingsFieldName =
  | typeof ACCOUNT_FIELD
  | typeof ADMINISTRATOR_FIELD
  | typeof CALENDAR_FIELD
  | typeof INVITABLE_GROUP_FIELD
  | typeof ORGANISER_GROUP_FIELD
