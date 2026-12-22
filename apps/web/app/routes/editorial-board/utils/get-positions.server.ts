import { prisma } from '~/utils/db.server'
import { nameCollator } from '~/utils/name-collator'

/**
 * Reads the newsroom from the web's own database: its roles in the roster's
 * order, each with the names of the people in the newsroom who have it. A role
 * nobody in the newsroom has is left out (15a).
 *
 * @returns The positions, none when the roster has not reached the web yet.
 */
export const getPositions = async () => {
  const roles = await prisma.newsroomRole.findMany({
    orderBy: { position: 'asc' },
    select: {
      authors: { select: { name: true }, where: { isInNewsroom: true } },
      id: true,
      webLabel: true,
    },
    where: { authors: { some: { isInNewsroom: true } } },
  })

  return roles.map(({ authors, id, webLabel }) => ({
    id,
    label: webLabel,
    members: authors.map((author) => author.name).sort(nameCollator.compare),
  }))
}
