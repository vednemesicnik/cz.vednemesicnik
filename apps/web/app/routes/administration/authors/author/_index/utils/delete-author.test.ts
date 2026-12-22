import { beforeEach, describe, expect, test, vi } from 'vitest'

const { authorDelete, authorFindUniqueOrThrow, publishAccountEvent } =
  vi.hoisted(() => ({
    authorDelete: vi.fn(),
    authorFindUniqueOrThrow: vi.fn(),
    publishAccountEvent: vi.fn(),
  }))

vi.mock('~/utils/sse/publish-account-event.server', () => ({
  publishAccountEvent,
}))

vi.mock('~/utils/db.server', () => {
  const transaction = {
    author: {
      delete: authorDelete,
      findUniqueOrThrow: authorFindUniqueOrThrow,
    },
  }

  return {
    prisma: {
      $transaction: (run: (client: typeof transaction) => unknown) =>
        run(transaction),
    },
  }
})
vi.mock('~/utils/permissions/user/actions/with-user-permission.server', () => ({
  withUserPermission: (
    _request: Request,
    options: { execute: (context: unknown) => unknown },
  ) => options.execute({ userId: 'admin' }),
}))

import { deleteAuthor } from './delete-author'

const NO_REFERENCES = {
  articleCategories: 0,
  articles: 0,
  articleTags: 0,
  contentLogs: 0,
  issues: 0,
  podcastEpisodes: 0,
  podcasts: 0,
  reviews: 0,
}

const storedAuthor = (
  counts: Partial<typeof NO_REFERENCES> = {},
  user: { id: string; role: { name: string } } | null = null,
) => ({ _count: { ...NO_REFERENCES, ...counts }, rosterId: null, user })

const remove = () =>
  deleteAuthor(new Request('https://test.local/administration/authors/a1'), {
    id: 'a1',
    target: { userId: undefined },
  })

describe('deleteAuthor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  test('deletes an author nothing holds', async () => {
    authorFindUniqueOrThrow.mockResolvedValue(storedAuthor())

    await expect(remove()).resolves.toEqual({ status: 'deleted' })
    expect(authorDelete).toHaveBeenCalledWith({ where: { id: 'a1' } })
    expect(publishAccountEvent).toHaveBeenCalledWith({
      change: 'delete',
      entity: 'author',
      entityId: 'a1',
    })
  })

  test.each([
    ['only on articles', storedAuthor({ articles: 1 })],
    ['referenced by a category', storedAuthor({ articleCategories: 1 })],
    ['referenced only by an approval', storedAuthor({ reviews: 1 })],
    ['standing only in content history', storedAuthor({ contentLogs: 1 })],
    ['on the newsroom’s roster', { ...storedAuthor(), rosterId: 'person-1' }],
    [
      'with an account',
      storedAuthor({}, { id: 'user-1', role: { name: 'member' as const } }),
    ],
  ])('refuses an author %s, and leaves it in place', async (_case, author) => {
    authorFindUniqueOrThrow.mockResolvedValue(author)

    await expect(remove()).resolves.toMatchObject({
      deleteBlock: { deletable: false },
      status: 'blocked',
    })
    expect(authorDelete).not.toHaveBeenCalled()
    expect(publishAccountEvent).not.toHaveBeenCalled()
  })
})
