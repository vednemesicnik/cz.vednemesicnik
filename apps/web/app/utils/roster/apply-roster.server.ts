import { AUTHOR_REFERENCES_SELECT } from '~/utils/author-references/author-references-select'
import { getAuthorDeleteBlock } from '~/utils/author-references/get-author-delete-block'
import { prisma } from '~/utils/db.server'
import { isAssociationAuthor } from '~/utils/is-association-author'
import type { AccountEvent } from '~/utils/sse/account-event'

import { planRosterSync } from './plan-roster-sync'
import type { Roster } from './roster-schema'

// The first run creates an author for everybody on the roster, one by one.
const TRANSACTION_TIMEOUT_MS = 30_000

const LOWEST_ROLE = 'contributor'

type AppliedRoster = {
  changes: Pick<AccountEvent, 'change' | 'entityId'>[]
  links: { authorId: string; rosterId: string }[]
  missingRosterIds: string[]
  releasedAuthorIds: string[]
}

/**
 * Makes the web's authors follow the newsroom's roster, in one transaction, so
 * a failure leaves them as they were. The roster owns the name, the state and
 * the newsroom roles; the bio, the account with its photo and the author role
 * (a permission) are the web's and are never written. A new author gets the
 * lowest author role and no account.
 *
 * @param roster - The validated answer of Publikace.
 * @returns What changed, for the open pages; which authors were tied to a
 *   person by their name and which an erasure untied; and the roster ids the
 *   answer no longer explains.
 */
export const applyRoster = (roster: Roster): Promise<AppliedRoster> =>
  prisma.$transaction(
    async (transaction) => {
      const lowestRole = await transaction.authorRole.findUniqueOrThrow({
        select: { id: true },
        where: { name: LOWEST_ROLE },
      })
      const authors = await transaction.author.findMany({
        select: {
          ...AUTHOR_REFERENCES_SELECT,
          bio: true,
          createdAt: true,
          id: true,
          isInNewsroom: true,
          name: true,
          newsroomRoles: { select: { id: true } },
          roleId: true,
          rosterId: true,
          rosterReleasedAt: true,
        },
      })

      const plan = planRosterSync(
        roster,
        authors.map((author) => {
          // What else than the roster holds it. Nobody is signed in here, so no
          // account is the viewer's own.
          const isDeletable = getAuthorDeleteBlock(
            { ...author, rosterId: null },
            '',
          ).deletable

          return {
            createdAt: author.createdAt,
            hasAccount: author.user !== null,
            id: author.id,
            isAssociation: isAssociationAuthor(author),
            isDeletable,
            isInNewsroom: author.isInNewsroom,
            isUntouched:
              isDeletable &&
              author.bio === null &&
              author.roleId === lowestRole.id,
            name: author.name,
            newsroomRoleIds: author.newsroomRoles.map((role) => role.id),
            rosterId: author.rosterId,
            rosterReleasedAt: author.rosterReleasedAt,
          }
        }),
      )

      const storedRoles = await transaction.newsroomRole.findMany()
      const changedRoleIds = new Set<string>()

      for (const [position, role] of roster.roles.entries()) {
        const stored = storedRoles.find(({ id }) => id === role.id)

        if (
          stored?.name === role.name &&
          stored.webLabel === role.webLabel &&
          stored.position === position
        ) {
          continue
        }

        const { id, name, webLabel } = role
        await transaction.newsroomRole.upsert({
          create: { id, name, position, webLabel },
          update: { name, position, webLabel },
          where: { id },
        })
        changedRoleIds.add(id)
      }

      // Before the links: the roster's id is unique, and an author that gives
      // way holds the one its successor takes.
      await transaction.author.deleteMany({
        where: { id: { in: plan.deletedAuthorIds } },
      })

      for (const authorId of plan.releasedAuthorIds) {
        await transaction.author.update({
          data: {
            isInNewsroom: false,
            newsroomRoles: { set: [] },
            rosterId: null,
            rosterReleasedAt: new Date(),
          },
          where: { id: authorId },
        })
      }

      for (const { authorId, person } of [...plan.links, ...plan.updates]) {
        await transaction.author.update({
          data: {
            isInNewsroom: person.isInNewsroom,
            name: person.name,
            newsroomRoles: { set: person.roleIds.map((id) => ({ id })) },
            rosterId: person.id,
          },
          where: { id: authorId },
        })
      }

      const createdAuthorIds: string[] = []

      for (const person of plan.creates) {
        const author = await transaction.author.create({
          data: {
            isInNewsroom: person.isInNewsroom,
            name: person.name,
            newsroomRoles: { connect: person.roleIds.map((id) => ({ id })) },
            roleId: lowestRole.id,
            rosterId: person.id,
          },
          select: { id: true },
        })
        createdAuthorIds.push(author.id)
      }

      // Last: whoever held a role the roster no longer has lost it above.
      await transaction.newsroomRole.deleteMany({
        where: { id: { notIn: roster.roles.map((role) => role.id) } },
      })

      // A renamed role changes what its holders' rows show.
      const roleHolderIds = authors
        .filter(({ newsroomRoles }) =>
          newsroomRoles.some((role) => changedRoleIds.has(role.id)),
        )
        .map((author) => author.id)
      const deletedAuthorIds = new Set(plan.deletedAuthorIds)
      const updatedAuthorIds = new Set(
        [
          ...plan.releasedAuthorIds,
          ...plan.links.map((link) => link.authorId),
          ...plan.updates.map((update) => update.authorId),
          ...roleHolderIds,
        ].filter((authorId) => !deletedAuthorIds.has(authorId)),
      )

      return {
        changes: [
          ...createdAuthorIds.map((entityId) => ({
            change: 'create' as const,
            entityId,
          })),
          ...[...updatedAuthorIds].map((entityId) => ({
            change: 'update' as const,
            entityId,
          })),
          ...[...deletedAuthorIds].map((entityId) => ({
            change: 'delete' as const,
            entityId,
          })),
        ],
        links: plan.links.map(({ authorId, person }) => ({
          authorId,
          rosterId: person.id,
        })),
        missingRosterIds: plan.missingRosterIds,
        releasedAuthorIds: plan.releasedAuthorIds,
      }
    },
    { timeout: TRANSACTION_TIMEOUT_MS },
  )
