import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import type { MembershipAnswer } from './group-membership.server.ts'
import { answerUnknownGroups } from './unknown-groups.server.ts'

const EMAIL = 'eva@vednemesicnik.test'

const ANSWERS: Record<string, MembershipAnswer> = {
  'redakce@vednemesicnik.test': { groupName: 'Redakce', status: 'not-member' },
  'spolek@vednemesicnik.test': { displayName: null, groupName: 'Spolek', status: 'member' },
  'vedeni@vednemesicnik.test': { status: 'unavailable' },
  'vybor@vednemesicnik.test': { status: 'unknown-group' },
}

describe('answerUnknownGroups', () => {
  it('names only the groups the service does not know, not those it could not answer about', async () => {
    let response = await answerUnknownGroups(
      async (_email, group) => ANSWERS[group] ?? { status: 'unavailable' },
      EMAIL,
      Object.keys(ANSWERS),
    )

    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.deepEqual(await response.json(), { unknownGroups: ['vybor@vednemesicnik.test'] })
  })

  it('asks about an address listed twice once', async () => {
    let asked: string[] = []
    let group = 'vybor@vednemesicnik.test'
    let response = await answerUnknownGroups(
      async (email, address) => {
        asked.push(`${email} ${address}`)
        return { status: 'unknown-group' }
      },
      EMAIL,
      [group, group],
    )

    assert.deepEqual(asked, [`${EMAIL} ${group}`])
    assert.deepEqual(await response.json(), { unknownGroups: [group] })
  })
})
