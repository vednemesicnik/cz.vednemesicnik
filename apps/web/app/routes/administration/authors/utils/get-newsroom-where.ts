import type { Prisma } from '@generated/prisma/client'

import type { NewsroomFilter } from '~/config/newsroom-filter-config'

const WHERE_BY_VALUE: Record<NewsroomFilter, Prisma.AuthorWhereInput> = {
  in: { isInNewsroom: true, rosterId: { not: null } },
  outside: { isInNewsroom: false, rosterId: { not: null } },
  unlisted: { rosterId: null },
}

/**
 * The Redakce filter of the author list as a query (design 28a).
 *
 * @param values - The chosen values, any of which an author may match.
 * @returns The condition; all three values together are everyone, as no
 *   value is.
 */
export const getNewsroomWhere = (
  values: NewsroomFilter[],
): Prisma.AuthorWhereInput => ({
  OR: values.map((value) => WHERE_BY_VALUE[value]),
})
