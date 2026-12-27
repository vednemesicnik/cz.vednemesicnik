import type { AdministratorRowProps } from '@vednemesicnik/ui/public/administrator-row/component.tsx'

import { formatDate } from '../prague-time.ts'

/** An administrator as Settings lists them; who added them only where the app stores it. */
export type ListedAdministrator = {
  addedAt: Temporal.Instant
  addedBy?: string | null
  addedByName?: string | null
  displayName: string | null
  email: string
  id: string
}

/**
 * Whether Settings offers to remove an administrator: nobody removes themselves, and the last one
 * stays. The store that removes them holds the same rule.
 *
 * @param self The address of the person who looks.
 */
export function isRemovable(
  administrator: { email: string },
  listed: readonly unknown[],
  self: string,
): boolean {
  return listed.length > 1 && administrator.email !== self
}

export type AdministratorRowsOptions = {
  /** Where the question before a removal is. */
  removeHref: (id: string) => string
  /** The address of the person who looks. */
  self: string
}

/** What `AdministratorRow` draws of each administrator, in the order they are listed. */
export function administratorRows(
  administrators: readonly ListedAdministrator[],
  { removeHref, self }: AdministratorRowsOptions,
): AdministratorRowProps[] {
  return administrators.map((administrator) => ({
    addedBy: administrator.addedByName ?? administrator.addedBy,
    addedOn: formatDate(administrator.addedAt),
    displayName: administrator.displayName,
    email: administrator.email,
    isSelf: administrator.email === self,
    removeHref: isRemovable(administrator, administrators, self)
      ? removeHref(administrator.id)
      : undefined,
  }))
}
