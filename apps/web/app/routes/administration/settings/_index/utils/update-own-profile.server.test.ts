import { beforeEach, describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  authorFindUniqueOrThrow: vi.fn(),
  authorUpdate: vi.fn(),
}))

vi.mock('~/utils/db.server', () => {
  const transaction = {
    author: {
      findUniqueOrThrow: mocks.authorFindUniqueOrThrow,
      update: mocks.authorUpdate,
    },
  }

  return {
    prisma: {
      $transaction: (callback: (client: typeof transaction) => unknown) =>
        callback(transaction),
    },
  }
})

import { updateOwnProfile } from './update-own-profile.server'

const profile = {
  authorId: 'author',
  bio: 'Píše o knihách.',
  name: 'Jakub Novák',
}

describe('updateOwnProfile', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  test('saves the name and the bio', async () => {
    mocks.authorFindUniqueOrThrow.mockResolvedValue({ rosterId: null })

    await updateOwnProfile(profile)

    expect(mocks.authorUpdate).toHaveBeenCalledWith({
      data: { bio: 'Píše o knihách.', name: 'Jakub Novák' },
      where: { id: 'author' },
    })
  })

  test('saves only the bio of a person on the newsroom’s roster', async () => {
    mocks.authorFindUniqueOrThrow.mockResolvedValue({ rosterId: 'person-1' })

    await updateOwnProfile(profile)

    expect(mocks.authorUpdate).toHaveBeenCalledWith({
      data: { bio: 'Píše o knihách.' },
      where: { id: 'author' },
    })
  })

  test('keeps the stored name when none was sent', async () => {
    mocks.authorFindUniqueOrThrow.mockResolvedValue({ rosterId: null })

    await updateOwnProfile({ authorId: 'author', bio: 'Píše o knihách.' })

    expect(mocks.authorUpdate).toHaveBeenCalledWith({
      data: { bio: 'Píše o knihách.', name: undefined },
      where: { id: 'author' },
    })
  })
})
