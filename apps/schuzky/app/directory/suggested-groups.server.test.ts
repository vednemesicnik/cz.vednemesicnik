import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { InvitableGroup } from '../data/invitable-groups.server.ts'
import type { GroupMembers } from './directory.server.ts'
import { createSuggestedGroups } from './suggested-groups.server.ts'

const START = Temporal.Instant.from('2026-12-14T10:00:00Z')

function listed(email: string, name: string | null, id: string): InvitableGroup {
  return { addedAt: START, email, id, name }
}

function members(count: number, name: string | null): GroupMembers {
  let people = Array.from({ length: count }, (_, index) => ({
    email: `clen.${index}@vednemesicnik.test`,
    name: null,
  }))
  return { members: people, name, status: 'ok' }
}

function start(answers: Record<string, GroupMembers | Promise<GroupMembers>>) {
  let at = START
  let asked: string[] = []
  let recorded: string[][] = []
  let list = [
    listed('clenove@vednemesicnik.test', 'Členové', '1'),
    listed('web@vednemesicnik.test', null, '2'),
  ]
  let search = createSuggestedGroups({
    directory: {
      async members(group) {
        asked.push(group)
        return answers[group] ?? { closedGroup: null, status: 'unknown-group' }
      },
    },
    invitableGroups: {
      list: async () => list,
      recordName: async (email, name) => void recorded.push([email, name]),
    },
    now: () => at,
    waitMs: 20,
  })
  return {
    answers,
    asked,
    later(duration: Temporal.DurationLike) {
      at = at.add(duration)
    },
    list,
    recorded,
    search,
  }
}

describe('createSuggestedGroups', () => {
  it('finds a listed group by its current name without diacritics, with its size', async () => {
    let { recorded, search } = start({
      'clenove@vednemesicnik.test': members(3, 'Členové'),
      'web@vednemesicnik.test': members(2, 'Redakce webu'),
    })
    assert.deepEqual(await search('clen'), [
      { email: 'clenove@vednemesicnik.test', memberCount: 3, name: 'Členové' },
    ])
    assert.deepEqual(await search('redak'), [
      { email: 'web@vednemesicnik.test', memberCount: 2, name: 'Redakce webu' },
    ])
    assert.deepEqual(recorded, [['web@vednemesicnik.test', 'Redakce webu']])
  })

  it('reads a group once in ten minutes, and forgets one taken off the list at once', async () => {
    let { asked, later, list, search } = start({
      'clenove@vednemesicnik.test': members(3, 'Členové'),
      'web@vednemesicnik.test': members(2, 'Redakce webu'),
    })
    await Promise.all([search('clen'), search('web')])
    later({ minutes: 9 })
    await search('web')
    assert.equal(asked.length, 2)

    list.pop()
    assert.deepEqual(await search('web'), [])
    later({ minutes: 1 })
    await search('clen')
    assert.equal(asked.length, 3)
  })

  it('leaves out a group that cannot be read, and asks about it again in a minute', async () => {
    let { answers, later, search } = start({ 'web@vednemesicnik.test': { status: 'unavailable' } })
    assert.deepEqual(await search('web'), [])
    answers['web@vednemesicnik.test'] = members(2, 'Redakce webu')
    assert.deepEqual(await search('web'), [])
    later({ seconds: 60 })
    assert.equal((await search('web')).length, 1)
  })

  it('does not wait for a slow group, whose answer serves the next search', async () => {
    let slow = Promise.withResolvers<GroupMembers>()
    let { asked, search } = start({
      'clenove@vednemesicnik.test': members(3, 'Členové'),
      'web@vednemesicnik.test': slow.promise,
    })
    assert.equal((await search('e')).length, 1)
    slow.resolve(members(2, 'Redakce webu'))
    assert.equal((await search('e')).length, 2)
    assert.equal(asked.length, 2)
  })

  it('does not remember a reading that broke', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let broken = Promise.reject<GroupMembers>(new Error('database is locked'))
    broken.catch(() => {})
    let { answers, search } = start({ 'web@vednemesicnik.test': broken })
    await assert.rejects(() => search('web'), /locked/)
    answers['web@vednemesicnik.test'] = members(2, 'Redakce webu')
    assert.equal((await search('web')).length, 1)
  })
})
