import type { SettingsField } from '@vednemesicnik/ui/public/settings-change-line/component.tsx'

import { kindById, type RequestKind } from './request-kinds.ts'

/*
 * The fields of Settings whose changes are recorded, as `settings_changes.field` names them: the
 * group of each kind of request and the account an admission is filed as.
 */

/** The field a connection of the app's account is recorded under. */
export const ACCOUNT_FIELD = 'app-account'

const GROUP_SUFFIX = '-group'

/** The field a kind's group is recorded under. */
export function groupField(kind: string): string {
  return `${kind}${GROUP_SUFFIX}`
}

/**
 * What a recorded field is called in a sentence. One of a kind the app no longer has is only
 * _žádosti_.
 */
export function settingsField(kinds: readonly RequestKind[], field: string): SettingsField {
  let kind = kindById(kinds, field.slice(0, -GROUP_SUFFIX.length))
  let requests = kind === null ? 'žádosti' : `žádosti o ${kind.queueObject}`
  return { gender: 'feminine', isAddress: true, noun: `skupina pro ${requests}` }
}
