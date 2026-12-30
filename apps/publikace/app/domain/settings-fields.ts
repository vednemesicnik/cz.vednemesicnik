/*
 * The fields of Settings whose changes are recorded, as `settings_changes.field` names them, each
 * with an address for its value. The page of changes words them
 * (`actions/settings/changes/change-view.tsx`).
 */

/** An account given access by name, or taken off the list. */
export const ACCESS_ACCOUNT_FIELD = 'access-account'

/** A Google group given access or taken off the list. */
export const ACCESS_GROUP_FIELD = 'access-group'

/** A named account made an administrator, or no longer one. */
export const ADMINISTRATOR_FIELD = 'administrator'

/** The one address of the proofreaders. */
export const PROOFREADERS_FIELD = 'proofreaders'

/** The app's account on Drive, when somebody connects it. */
export const ACCOUNT_FIELD = 'app-account'
