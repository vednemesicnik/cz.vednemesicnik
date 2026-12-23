import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { describe, it } from 'remix/test'

import { signActivityLink } from '../../../auth/activity-link.server.ts'
import {
  activityLinkSecret,
  appOrigin,
  type Environment,
} from '../../../auth/environment.server.ts'
import { createRosterStore } from '../../../data/roster.server.ts'
import { createSuggestionStore } from '../../../data/suggestions.server.ts'
import { today } from '../../../domain/roster-list.ts'
import { now } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import { seedRound } from '../../../seed-activity.server.ts'
import { seedRoster } from '../../../seed-roster.server.ts'
import {
  createTestApp,
  seedArticle,
  seedIssue,
  TEST_ENVIRONMENT,
  type TestApp,
} from '../../../test-app.server.ts'
import { ROSTER_ANSWERS_PER_HOUR, ROSTER_BODY_LIMIT, type RosterAnswer } from './roster.ts'

const SECRET = 'web-secret-of-at-least-thirty-two-characters'
const ENVIRONMENT: Environment = { ...TEST_ENVIRONMENT, SOURCE_SECRET_WEB: SECRET }

function post(app: TestApp, body: string): Promise<Response> {
  return app.fetch(
    new Request(new URL('/api/v1/web/roster', appOrigin(ENVIRONMENT)), { body, method: 'POST' }),
  )
}

/** Asks as the web does: an empty question signed with its secret, now. */
function ask(app: TestApp, secret = SECRET, offsetSeconds = 0): Promise<Response> {
  let timestamp = Math.floor(now().epochMilliseconds / 1000) + offsetSeconds
  return post(app, JSON.stringify(signEnvelope(secret, '{}', timestamp)))
}

async function withRoster(run: (app: TestApp) => Promise<void>): Promise<void> {
  let app = await createTestApp({ environment: ENVIRONMENT })
  try {
    await seedRoster(app)
    await run(app)
  } finally {
    await app.close()
  }
}

describe('the answer to the web (POST /api/v1/web/roster)', () => {
  it('does not exist without the secret', async () => {
    let app = await createTestApp()
    try {
      let response = await ask(app)
      assert.equal(response.status, 404)
    } finally {
      await app.close()
    }
  })

  it('refuses a wrong secret, an old signature and a body too large', async () => {
    await withRoster(async (app) => {
      assert.equal((await ask(app, 'another-secret-of-thirty-two-characters')).status, 401)
      assert.equal((await ask(app, SECRET, -600)).status, 401)
      assert.equal((await post(app, 'x'.repeat(ROSTER_BODY_LIMIT + 1))).status, 413)
    })
  })

  it('answers the roles in order and everybody with their roles and state', async () => {
    await withRoster(async (app) => {
      let response = await ask(app)
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('Cache-Control'), 'no-store')
      assert.equal(response.headers.getSetCookie().length, 0)
      let answer = (await response.json()) as RosterAnswer
      assert.deepEqual(answer.roles[0], {
        id: answer.roles[0]?.id,
        name: 'Šéfredaktorka/šéfredaktor',
        webLabel: 'Šéfredakce',
      })
      let marie = answer.people.find(({ name }) => name === 'Marie Horáková')
      assert.equal(marie?.isInNewsroom, true)
      assert.deepEqual(
        marie?.roleIds,
        answer.roles.slice(0, 2).map(({ id }) => id),
      )
      let alzbeta = answer.people.find(({ name }) => name === 'Alžběta Černá')
      assert.equal(alzbeta?.isInNewsroom, false)
      assert.deepEqual(answer.removedIds, [])
    })
  })

  it('names nothing of a person but the ID, the name, the roles and the state', async () => {
    await withRoster(async (app) => {
      let text = await (await ask(app)).text()
      let answer = JSON.parse(text) as RosterAnswer
      for (let person of answer.people) {
        assert.deepEqual(Object.keys(person).sort(), ['id', 'isInNewsroom', 'name', 'roleIds'])
      }
      assert.equal(text.includes('@'), false)
      assert.equal(/\d{4}-\d{2}-\d{2}/.test(text), false)
    })
  })

  it('has whoever left by the activity question’s link as outside the newsroom', async () => {
    await withRoster(async (app) => {
      let roundId = await seedRound(app, { askedAt: now(), personName: 'Marie Horáková' })
      let secret = activityLinkSecret(ENVIRONMENT) ?? ''
      let token = signActivityLink(secret, { answer: 'leave', roundId })
      let path = routes.links.activity.answer.href({ key: token })
      let left = await app.fetch(
        new Request(new URL(path, appOrigin(ENVIRONMENT)), { method: 'POST' }),
      )
      assert.equal(left.status, 303)

      let answer = (await (await ask(app)).json()) as RosterAnswer
      let marie = answer.people.find(({ name }) => name === 'Marie Horáková')
      assert.equal(marie?.isInNewsroom, false)
      assert.deepEqual(answer.removedIds, [])
    })
  })

  it('has nobody who is only proposed until an editor-in-chief confirms them', async () => {
    await withRoster(async (app) => {
      let anna = { email: 'anna.vesela@external.test', name: 'Anna Veselá' }
      await seedArticle(app, await seedIssue(app), 'Město', { at: now(), authors: [anna] })
      let suggestions = createSuggestionStore(app.database)
      assert.equal(await suggestions.count(now()), 1)
      let isOnWeb = async () => {
        let answer = (await (await ask(app)).json()) as RosterAnswer
        return answer.people.some(({ name }) => name === anna.name)
      }
      assert.equal(await isOnWeb(), false)

      let [role] = await createRosterStore(app.database).listRoles()
      await suggestions.confirm({
        at: now(),
        by: { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' },
        email: anna.email,
        isReturnSeen: false,
        person: { emails: [anna.email], joinedOn: null, name: anna.name, roleIds: [role!.id] },
      })
      assert.equal(await isOnWeb(), true)
    })
  })

  it('has somebody who is proposed to return only once an editor-in-chief brings them back', async () => {
    await withRoster(async (app) => {
      let alzbeta = { email: 'alzbeta.cerna@external.test', name: 'Alžběta Černá' }
      await seedArticle(app, await seedIssue(app), 'Město', { at: now(), authors: [alzbeta] })
      let suggestions = createSuggestionStore(app.database)
      assert.equal(await suggestions.count(now()), 1)
      let find = async () => {
        let answer = (await (await ask(app)).json()) as RosterAnswer
        return answer.people.find(({ name }) => name === alzbeta.name)
      }
      let before = await find()
      assert.equal(before?.isInNewsroom, false)

      await suggestions.returnPerson({
        at: now(),
        by: { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' },
        email: alzbeta.email,
        personId: before.id,
        today: today(),
      })
      assert.deepEqual(await find(), { ...before, isInNewsroom: true })
    })
  })

  it('answers an erased person by the ID alone', async () => {
    await withRoster(async (app) => {
      let store = createRosterStore(app.database)
      let eva = (await store.listPeople()).find(({ name }) => name === 'Eva Adamová')
      assert.ok(eva)
      await store.remove(eva.id, now())
      let text = await (await ask(app)).text()
      let answer = JSON.parse(text) as RosterAnswer
      assert.deepEqual(answer.removedIds, [eva.id])
      assert.equal(
        answer.people.some(({ id }) => id === eva.id),
        false,
      )
      assert.equal(text.includes('Eva Adamová'), false)
    })
  })

  it('refuses more answers than an hour allows, and counts no unsigned question', async () => {
    await withRoster(async (app) => {
      await ask(app, 'another-secret-of-thirty-two-characters')
      for (let count = 0; count < ROSTER_ANSWERS_PER_HOUR; count += 1) {
        assert.equal((await ask(app)).status, 200)
      }
      assert.equal((await ask(app)).status, 429)
    })
  })
})
