import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { organiser, RADA, startMeetings, testApp } from './meeting-steps.server.ts'

describe('Nová schůzka (12a–12c)', () => {
  beforeEach(async () => {
    await startMeetings('meetings')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('suggests people on the domain and only the groups on the allow-list, never cached', async () => {
    let jakub = await organiser()
    let response = await jakub.get(`${routes.meetings.directory.href()}?q=red`)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    let answer = (await response.json()) as {
      groups: { email: string }[]
      people: { email: string }[]
      status: string
    }
    assert.equal(answer.status, 'ok')
    assert.deepEqual(answer.groups.map((group) => group.email).sort(), [
      RADA,
      'web@vednemesicnik.test',
    ])
    assert.deepEqual(
      answer.people.map((person) => person.email),
      ['zdenek.redl@vednemesicnik.test'],
    )

    // Šéfredakce matches too, and is not on the list: neither its search nor its members.
    let members = await jakub.get(
      `${routes.meetings.directory.href()}?group=sefredakce@vednemesicnik.test`,
    )
    assert.deepEqual(await members.json(), { status: 'unknown-group' })

    testApp.directory.setMode('unavailable')
    let down = await jakub.get(`${routes.meetings.directory.href()}?q=red`)
    assert.deepEqual(await down.json(), { status: 'unavailable' })
  })
})
