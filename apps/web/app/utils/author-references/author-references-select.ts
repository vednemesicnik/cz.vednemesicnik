import type { Prisma } from '@generated/prisma/client'

/**
 * What holds an author (#767, #810): the content it stands on, the approvals
 * it gave, the content history it stands in, its account and the newsroom's
 * roster. Spread into a query's `select` and read with `getAuthorDeleteBlock`.
 */
export const AUTHOR_REFERENCES_SELECT = {
  _count: {
    select: {
      articleCategories: true,
      articles: true,
      articleTags: true,
      contentLogs: true,
      issues: true,
      podcastEpisodes: true,
      podcasts: true,
      reviews: true,
    },
  },
  rosterId: true,
  user: { select: { id: true, role: { select: { name: true } } } },
} satisfies Prisma.AuthorSelect
