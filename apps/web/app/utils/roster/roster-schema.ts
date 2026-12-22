import { z } from 'zod'

import { AUTHOR_CONFIG } from '~/config/author-config'

const hasUniqueIds = (rows: { id: string }[]) =>
  new Set(rows.map((row) => row.id)).size === rows.length

const personSchema = z.object({
  id: z.string().min(1),
  isInNewsroom: z.boolean(),
  name: z.string().trim().min(1).max(AUTHOR_CONFIG.nameMaxLength),
  roleIds: z.array(z.string()),
})

const roleSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  webLabel: z.string().min(1),
})

/**
 * Publikace's answer to `POST /api/v1/web/roster`: everybody on the newsroom's
 * roster, the roles in the order the web shows them, and the ids of people
 * erased on their request. A roster without people is refused like a malformed
 * one: a newsroom is never empty, so it can only be a mistake.
 */
export const rosterSchema = z
  .object({
    people: z.array(personSchema).min(1),
    removedIds: z.array(z.string()),
    roles: z.array(roleSchema),
  })
  .refine(({ people, roles }) => hasUniqueIds(people) && hasUniqueIds(roles), {
    message: 'An id is given twice',
  })
  .refine(
    ({ people, roles }) => {
      const roleIds = new Set(roles.map((role) => role.id))
      return people.every((person) =>
        person.roleIds.every((roleId) => roleIds.has(roleId)),
      )
    },
    { message: 'A person has a role the roster does not name' },
  )
  .refine(
    ({ people, removedIds }) => {
      const removed = new Set(removedIds)
      return people.every((person) => !removed.has(person.id))
    },
    { message: 'A person is both on the roster and removed' },
  )

export type Roster = z.infer<typeof rosterSchema>
