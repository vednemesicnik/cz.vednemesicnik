import type { Prisma } from '@generated/prisma/client'

/**
 * An author's place in the newsroom, the roles in the roster's order. Spread
 * into a query's `select` and read with `getAuthorNewsroom`.
 */
export const AUTHOR_NEWSROOM_SELECT = {
  isInNewsroom: true,
  newsroomRoles: { orderBy: { position: 'asc' }, select: { name: true } },
  rosterId: true,
} satisfies Prisma.AuthorSelect
