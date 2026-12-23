import type { Database } from 'remix/data-table'

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import type { RosterRole } from '../domain/roster.ts'
import { seedRoster } from '../seed-roster.server.ts'
import { createTestApp } from '../test-app.server.ts'
import { createEnrolmentStore } from './enrolments.server.ts'
import { createRosterRoleStore, type RosterRoleStore } from './roster-roles.server.ts'
import { createRosterStore, type RosterStore } from './roster.server.ts'
import { rosterPeople, rosterRoles } from './schema.generated.ts'

const AT = Temporal.Instant.from('2026-12-22T19:00:00Z')
const WRITER = 'Redaktorka/redaktor'
const PROOFREADER = 'Korektorka/korektor'

type Setup = {
  database: Database
  role(name: string): Promise<RosterRole>
  roles: RosterRoleStore
  roster: RosterStore
}

async function withRoles(run: (setup: Setup) => Promise<void>): Promise<void> {
  let app = await createTestApp()
  try {
    await seedRoster(app)
    let roster = createRosterStore(app.database)
    await run({
      database: app.database,
      async role(name) {
        let found = (await roster.listRoles()).find((one) => one.name === name)
        if (found === undefined) throw new Error(`${name} is not a role of the roster.`)
        return found
      },
      roles: createRosterRoleStore(app.database),
      roster,
    })
  } finally {
    await app.close()
  }
}

/** The names of the roles that have the mark, one at most. */
async function preselected(roster: RosterStore): Promise<string[]> {
  return (await roster.listRoles())
    .filter((role) => role.isPreselectedForArticles)
    .map(({ name }) => name)
}

describe('adding a role', () => {
  it('puts it last and says whose heading it shares', () =>
    withRoles(async ({ roles, roster }) => {
      let added = await roles.add({ name: 'Zvukařka/zvukař', webLabel: 'Zvuk' })
      assert.equal(added.kind === 'added' && added.sharedWith, null)
      let shared = await roles.add({ name: 'Editorka/editor', webLabel: 'Redakce' })
      assert.equal(shared.kind === 'added' && shared.sharedWith, WRITER)
      assert.deepEqual(
        (await roster.listRoles()).slice(-2).map(({ name }) => name),
        ['Zvukařka/zvukař', 'Editorka/editor'],
      )
    }))

  it('takes no name another role has, whatever its case and diacritics', () =>
    withRoles(async ({ roles, roster }) => {
      assert.deepEqual(await roles.add({ name: 'REDAKTORKA/Rédaktor', webLabel: 'Text' }), {
        kind: 'same-name',
        name: WRITER,
      })
      assert.equal((await roster.listRoles()).length, 8)
    }))
})

describe('editing a role', () => {
  it('keeps its people, its place and the mark', () =>
    withRoles(async ({ role, roles, roster }) => {
      let writer = await role(WRITER)
      let outcome = await roles.edit({
        id: writer.id,
        role: { name: 'Autorka/autor', webLabel: 'Texty' },
        seen: writer,
      })
      assert.deepEqual(outcome, { kind: 'saved', sharedWith: null })
      assert.equal((await roster.listRoles())[1]?.name, 'Autorka/autor')
      assert.deepEqual(await preselected(roster), ['Autorka/autor'])
      let eva = (await roster.listPeople()).find(({ name }) => name === 'Eva Adamová')
      assert.deepEqual(
        eva?.roles.map(({ name }) => name),
        ['Autorka/autor', PROOFREADER],
      )
    }))

  it('never writes over what somebody else changed meanwhile', () =>
    withRoles(async ({ role, roles }) => {
      let seen = await role(PROOFREADER)
      await roles.edit({ id: seen.id, role: { ...seen, webLabel: 'Jazyk' }, seen })
      assert.deepEqual(
        await roles.edit({ id: seen.id, role: { ...seen, name: 'Editorka/editor' }, seen }),
        { kind: 'changed-meanwhile', role: { name: PROOFREADER, webLabel: 'Jazyk' } },
      )
      assert.equal((await role(PROOFREADER)).webLabel, 'Jazyk')
    }))

  it('takes no other role’s name, and its own in another case', () =>
    withRoles(async ({ role, roles }) => {
      let seen = await role(PROOFREADER)
      assert.deepEqual(
        await roles.edit({ id: seen.id, role: { ...seen, name: 'redaktorka/redaktor' }, seen }),
        { kind: 'same-name', name: WRITER },
      )
      let outcome = await roles.edit({
        id: seen.id,
        role: { ...seen, name: 'korektorka/korektor' },
        seen,
      })
      assert.equal(outcome.kind, 'saved')
    }))

  it('names a shared heading only when the heading changed', () =>
    withRoles(async ({ role, roles }) => {
      let seen = await role(PROOFREADER)
      let shared = { name: seen.name, webLabel: 'Redakce' }
      assert.deepEqual(await roles.edit({ id: seen.id, role: shared, seen }), {
        kind: 'saved',
        sharedWith: WRITER,
      })
      let renamed = { name: 'Editorka/editor', webLabel: 'Redakce' }
      assert.deepEqual(await roles.edit({ id: seen.id, role: renamed, seen: shared }), {
        kind: 'saved',
        sharedWith: null,
      })
    }))

  it('finds no role that is gone', () =>
    withRoles(async ({ role, roles }) => {
      let seen = await role(PROOFREADER)
      assert.deepEqual(await roles.edit({ id: newRowId(), role: seen, seen }), { kind: 'gone' })
    }))
})

describe('removing a role', () => {
  it('refuses one that somebody has, in the newsroom or outside it', () =>
    withRoles(async ({ role, roles, roster }) => {
      let { id: writerId } = await role(WRITER)
      assert.deepEqual(await roles.remove(writerId), { kind: 'held' })

      let { id } = await role('Grafička/grafik')
      let holders = (await roster.listPeople()).filter((person) =>
        person.roles.some((held) => held.id === id),
      )
      let inNewsroom = holders.filter((person) => person.isInNewsroom)
      assert.deepEqual([holders.length, inNewsroom.length], [2, 1])
      for (let person of inNewsroom) await roster.remove(person.id, AT)
      assert.deepEqual(await roles.remove(id), { kind: 'held' })
    }))

  it('removes one that nobody has, once', () =>
    withRoles(async ({ role, roles, roster }) => {
      let { id, name } = await role('Poradkyně/poradce')
      assert.deepEqual(await roles.remove(id), { kind: 'removed', name })
      assert.deepEqual(await roles.remove(id), { kind: 'gone' })
      assert.equal((await roster.listRoles()).length, 7)
    }))

  it('takes the role off the enrolments that chose it, which are still answered', () =>
    withRoles(async ({ database, role, roles, roster }) => {
      let { id, name } = await role('Poradkyně/poradce')
      let enrolments = createEnrolmentStore(database)
      let enrolment = {
        at: AT,
        by: { email: 'hana.simkova@vednemesicnik.test', name: 'Hana Šimková' },
        email: 'jan.kovar@external.test',
        name: 'Jan Kovář',
        personId: null,
        requestId: newRowId(),
        roleIds: [id],
        seenPersonIds: [],
      }
      let first = await enrolments.accept(enrolment)
      assert.equal(first.kind, 'accepted')
      assert.match(JSON.stringify(first), new RegExp(name))

      let person = (await roster.listPeople()).find((one) => one.name === 'Jan Kovář')
      if (person === undefined) throw new Error('The enrolment added nobody.')
      assert.deepEqual(await roles.remove(id), { kind: 'held' })
      let photographer = await role('Fotografka/fotograf')
      let changed = await roster.edit({
        at: AT,
        by: enrolment.by,
        id: person.id,
        person: { ...person, joinedOn: null, roleIds: [photographer.id] },
        shownAt: AT,
      })
      assert.equal(changed.kind, 'saved')
      assert.equal((await roles.remove(id)).kind, 'removed')

      let again = await enrolments.accept(enrolment)
      assert.equal(again.kind, 'accepted')
      assert.doesNotMatch(JSON.stringify(again), new RegExp(name))
      assert.equal((await roster.listPeople()).length, 12)
    }))
})

describe('moving a role', () => {
  it('puts it one place on or where a drag ended, keeping every other in its order', () =>
    withRoles(async ({ roles, roster }) => {
      let order = async () => (await roster.listRoles()).map(({ id }) => id)
      let start = await order()
      let [first, second, third, ...rest] = start as [string, string, string, ...string[]]

      assert.equal((await roles.move({ id: second, seen: start, to: 'up' })).kind, 'moved')
      assert.deepEqual(await order(), [second, first, third, ...rest])
      let seen = await order()
      assert.equal((await roles.move({ id: second, seen, to: 2 })).kind, 'moved')
      assert.deepEqual(await order(), [first, third, second, ...rest])

      seen = await order()
      assert.equal((await roles.move({ id: first, seen, to: 'up' })).kind, 'stayed')
      assert.equal((await roles.move({ id: second, seen, to: 2 })).kind, 'stayed')
      assert.deepEqual(await order(), seen)

      await roles.add({ name: 'Zvukařka/zvukař', webLabel: 'Zvuk' })
      assert.deepEqual((await order()).slice(0, -1), seen)
    }))

  it('moves nothing from an order that is no longer there', () =>
    withRoles(async ({ role, roles, roster }) => {
      let order = async () => (await roster.listRoles()).map(({ id }) => id)
      let seen = await order()
      await roles.move({ id: seen[0]!, seen, to: 'down' })
      let moved = await order()
      assert.equal((await roles.move({ id: seen[3]!, seen, to: 0 })).kind, 'changed-meanwhile')
      assert.deepEqual(await order(), moved)

      let { id } = await role('Poradkyně/poradce')
      await roles.remove(id)
      assert.equal((await roles.move({ id, seen: moved, to: 'up' })).kind, 'changed-meanwhile')
      let present = await order()
      assert.equal((await roles.move({ id, seen: present, to: 'up' })).kind, 'changed-meanwhile')
      assert.deepEqual(await order(), present)
    }))
})

describe('the role filled in for whoever sent an article', () => {
  it('is none once its role is removed, until another gets the writer’s name', () =>
    withRoles(async ({ database, role, roles, roster }) => {
      let writer = await role(WRITER)
      let renamed = { name: 'Autorka/autor', webLabel: 'Texty' }
      await roles.edit({ id: writer.id, role: renamed, seen: writer })
      await roles.add({ name: WRITER, webLabel: 'Redakce' })
      assert.deepEqual(await preselected(roster), ['Autorka/autor'])

      await database.query(rosterPeople).delete()
      await roles.remove(writer.id)
      assert.deepEqual(await preselected(roster), [])
      let second = await role(WRITER)
      let relabelled = { name: WRITER, webLabel: 'Texty' }
      await roles.edit({ id: second.id, role: relabelled, seen: second })
      await roles.add({ name: 'Zvukařka/zvukař', webLabel: 'Zvuk' })
      assert.deepEqual(await preselected(roster), [])

      let other = { name: 'Autorka/autor', webLabel: 'Texty' }
      await roles.edit({ id: second.id, role: other, seen: relabelled })
      await roles.edit({ id: second.id, role: relabelled, seen: other })
      assert.deepEqual(await preselected(roster), [WRITER])
    }))

  it('is the writer in a database that starts without roles', () =>
    withRoles(async ({ database, roles, roster }) => {
      await database.query(rosterPeople).delete()
      await database.query(rosterRoles).delete()
      await roles.add({ name: PROOFREADER, webLabel: 'Korektura' })
      assert.deepEqual(await preselected(roster), [])
      await roles.add({ name: WRITER, webLabel: 'Redakce' })
      assert.deepEqual(await preselected(roster), [WRITER])
    }))
})
