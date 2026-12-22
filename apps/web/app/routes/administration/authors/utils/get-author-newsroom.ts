import type { Prisma } from '@generated/prisma/client'

import type { AUTHOR_NEWSROOM_SELECT } from './author-newsroom-select'

export type AuthorNewsroom = {
  roleNames: string[]
  stateLabel: string
  /** The state and roles on one line, under the name in the list (28a). */
  summary: string
}

/**
 * Where an author stands in the newsroom, as the list and the detail say it
 * (design 28a, 28b). The list names the roles only of people in the newsroom;
 * the detail keeps them for those outside it too.
 *
 * @param author - The author read with `AUTHOR_NEWSROOM_SELECT`.
 * @returns The state and the roles, or `null` for an author the newsroom's
 *   roster does not have.
 */
export const getAuthorNewsroom = ({
  isInNewsroom,
  newsroomRoles,
  rosterId,
}: Prisma.AuthorGetPayload<{
  select: typeof AUTHOR_NEWSROOM_SELECT
}>): AuthorNewsroom | null => {
  if (rosterId === null) return null

  const roleNames = newsroomRoles.map((role) => role.name)
  const stateLabel = isInNewsroom ? 'V redakci' : 'Mimo redakci'

  return {
    roleNames,
    stateLabel,
    summary:
      isInNewsroom && roleNames.length > 0
        ? `${stateLabel}: ${roleNames.join(', ')}`
        : stateLabel,
  }
}
