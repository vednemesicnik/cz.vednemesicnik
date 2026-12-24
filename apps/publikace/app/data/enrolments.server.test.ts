import type { Database } from 'remix/data-table'

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import type { RosterPerson } from '../domain/roster.ts'
import { seedRoster } from '../seed-roster.server.ts'
import { createTestApp } from '../test-app.server.ts'
import { createEnrolmentStore, type EnrolmentStore } from './enrolments.server.ts'
import { createRosterStore, type RosterStore } from './roster.server.ts'
import { rosterEnrolments } from './schema.generated.ts'

const AT = Temporal.Instant.from('2026-12-22T23:30:00Z')
const HANA = { email: 'hana.simkova@vednemesicnik.test', name: 'Hana Šimková' }
const JAN = { email: 'jan.kovar@external.test', name: 'Jan Kovář' }

type Setup = {
  /** Accepts the enrolment as an editor who saw the candidates as they stand now. */
  accept(
    enrolment: { email: string; name: string; requestId?: string },
    choice?: { personId?: string | null; roles?: string[]; seenPersonIds?: string[] },
  ): ReturnType<EnrolmentStore['accept']>
  database: Database
  enrolments: EnrolmentStore
  person(name: string): Promise<RosterPerson>
  roster: RosterStore
}

async function withRoster(run: (setup: Setup) => Promise<void>): Promise<void> {
  let app = await createTestApp()
  try {
    await seedRoster(app)
    let roster = createRosterStore(app.database)
    let enrolments = createEnrolmentStore(app.database)
    await run({
      async accept({ requestId = newRowId(), ...applicant }, choice = {}) {
        let { candidates, roles } = await enrolments.lookUp({ ...applicant, requestId })
        let names = choice.roles ?? ['Fotografka/fotograf']
        return enrolments.accept({
          ...applicant,
          at: AT,
          by: HANA,
          personId: choice.personId ?? null,
          requestId,
          roleIds: roles.filter(({ name }) => names.includes(name)).map(({ id }) => id),
          seenPersonIds: choice.seenPersonIds ?? candidates.map(({ person }) => person.id),
        })
      },
      database: app.database,
      enrolments,
      async person(name) {
        let found = (await roster.listPeople()).find((one) => one.name === name)
        if (found === undefined) throw new Error(`${name} is not on the roster.`)
        return found
      },
      roster,
    })
  } finally {
    await app.close()
  }
}

function roleNames(person: RosterPerson): string[] {
  return person.roles.map(({ name }) => name)
}

describe('the enrolments the roster takes', () => {
  it('adds somebody new to the newsroom from the day in Prague, signed by who accepted them', () =>
    withRoster(async ({ accept, person }) => {
      let outcome = await accept(JAN, { roles: ['Fotografka/fotograf', 'Redaktorka/redaktor'] })
      assert.deepEqual(outcome, {
        acceptance: {
          name: JAN.name,
          outcome: 'new',
          roles: ['Redaktorka/redaktor', 'Fotografka/fotograf'],
        },
        isRepeated: false,
        kind: 'accepted',
      })
      let jan = await person(JAN.name)
      assert.equal(jan.isInNewsroom, true)
      assert.equal(jan.joinedOn?.toString(), '2026-12-23')
      assert.equal(jan.cameOn?.toString(), '2026-12-23')
      assert.deepEqual(jan.emails, [JAN.email])
      assert.deepEqual(jan.changedBy, HANA)
      assert.deepEqual(roleNames(jan), ['Redaktorka/redaktor', 'Fotografka/fotograf'])
    }))

  it('brings somebody back with the roles they had, the new ones and the day they first joined', () =>
    withRoster(async ({ accept, person }) => {
      let before = await person('Alžběta Černá')
      let outcome = await accept(
        { email: before.emails[0]!, name: before.name },
        { personId: before.id },
      )
      assert.ok(outcome.kind === 'accepted')
      assert.deepEqual(outcome.acceptance, {
        name: before.name,
        outcome: 'returned',
        roles: ['Fotografka/fotograf'],
      })
      let after = await person('Alžběta Černá')
      assert.equal(after.isInNewsroom, true)
      assert.equal(after.leftOn, null)
      assert.equal(after.cameOn?.toString(), '2026-12-23')
      assert.equal(after.joinedOn?.toString(), before.joinedOn?.toString())
      assert.deepEqual(roleNames(after), ['Redaktorka/redaktor', 'Fotografka/fotograf'])
    }))

  it('adds a role and an address to somebody in the newsroom and keeps their name', () =>
    withRoster(async ({ accept, person }) => {
      let before = await person('Tereza Malá')
      let outcome = await accept(
        { email: 'tereza@external.test', name: 'tereza mala' },
        { personId: before.id },
      )
      assert.ok(outcome.kind === 'accepted')
      assert.equal(outcome.acceptance.outcome, 'member')
      assert.equal(outcome.acceptance.name, 'Tereza Malá')
      let after = await person('Tereza Malá')
      assert.deepEqual(after.emails, [...before.emails, 'tereza@external.test'])
      assert.deepEqual(roleNames(after), ['Grafička/grafik', 'Fotografka/fotograf'])
      assert.deepEqual(after.changedBy, HANA)
    }))

  it('takes somebody in the newsroom with a role as they are, and records only the day', () =>
    withRoster(async ({ accept, person }) => {
      let before = await person('Tereza Malá')
      let outcome = await accept(
        { email: before.emails[0]!, name: before.name },
        { personId: before.id, roles: [] },
      )
      assert.ok(outcome.kind === 'accepted')
      assert.deepEqual(outcome.acceptance.roles, [])
      assert.notEqual(before.cameOn?.toString(), '2026-12-23')
      let after = await person('Tereza Malá')
      assert.deepEqual(after, { ...before, cameOn: Temporal.PlainDate.from('2026-12-23') })
    }))

  it('leaves nobody without a role', () =>
    withRoster(async ({ accept, person }) => {
      assert.deepEqual(await accept(JAN, { roles: [] }), { kind: 'changed' })
      let klara = await person('Klára Dvořáková')
      let applicant = { email: klara.emails[0]!, name: klara.name }
      let choice = { personId: klara.id, roles: [] }
      assert.deepEqual(await accept(applicant, choice), { kind: 'changed' })
    }))

  it('writes an enrolment once and answers what the first call wrote', () =>
    withRoster(async ({ accept, database, enrolments, roster }) => {
      let requestId = newRowId()
      let first = await accept({ ...JAN, requestId })
      let people = await roster.listPeople()
      let second = await accept({ ...JAN, requestId }, { roles: ['Grafička/grafik'] })
      assert.ok(first.kind === 'accepted')
      assert.deepEqual(second, { ...first, isRepeated: true })
      assert.deepEqual(await roster.listPeople(), people)
      assert.equal(await database.count(rosterEnrolments), 1)
      let { earlier } = await enrolments.lookUp({ ...JAN, requestId })
      assert.deepEqual(earlier, { acceptance: first.acceptance, kind: 'accepted' })
    }))

  it('writes an enrolment sent twice at one moment once', () =>
    withRoster(async ({ enrolments, roster }) => {
      let [role] = await roster.listRoles()
      let input = {
        ...JAN,
        at: AT,
        by: HANA,
        personId: null,
        requestId: newRowId(),
        roleIds: [role!.id],
        seenPersonIds: [],
      }
      let outcomes = await Promise.all([enrolments.accept(input), enrolments.accept(input)])
      assert.deepEqual(
        outcomes.map((outcome) => outcome.kind === 'accepted' && outcome.isRepeated),
        [false, true],
      )
      let people = await roster.listPeople()
      assert.equal(people.filter(({ name }) => name === JAN.name).length, 1)
    }))

  it('writes nothing when somebody else matches than the editor saw', () =>
    withRoster(async ({ accept, person, roster }) => {
      let alzbeta = await person('Alžběta Černá')
      let applicant = { email: 'cerna.a@external.test', name: alzbeta.name }
      let people = await roster.listPeople()
      assert.deepEqual(await accept(applicant, { seenPersonIds: [] }), { kind: 'changed' })
      await roster.remove(alzbeta.id, AT)
      let choice = { personId: alzbeta.id, seenPersonIds: [alzbeta.id] }
      assert.deepEqual(await accept(applicant, choice), { kind: 'changed' })
      assert.equal((await roster.listPeople()).length, people.length - 1)
    }))

  it('gives an address somebody has to nobody else, new or on the roster', () =>
    withRoster(async ({ accept, person, roster }) => {
      let tereza = await person('Tereza Malá')
      let eva = await person('Eva Adamová')
      let people = await roster.listPeople()
      for (let name of ['Tereza Mala', 'Petr Malý', eva.name]) {
        for (let personId of [null, eva.id]) {
          let outcome = await accept({ email: tereza.emails[0]!, name }, { personId })
          assert.deepEqual(outcome, { kind: 'changed' })
        }
      }
      assert.deepEqual(await roster.listPeople(), people)
    }))

  it('accepts the owner of the address under the name the roster has', () =>
    withRoster(async ({ accept, person, roster }) => {
      let tereza = await person('Tereza Malá')
      let applicant = { email: tereza.emails[0]!, name: 'Petr Malý' }
      let outcome = await accept(applicant, { personId: tereza.id })
      assert.equal(outcome.kind, 'accepted')
      let after = await roster.find(tereza.id)
      assert.deepEqual([after?.name, after?.emails], [tereza.name, tereza.emails])
    }))

  it('adds a namesake with an address of their own', () =>
    withRoster(async ({ accept }) => {
      let namesake = await accept({ email: 'jina.mala@external.test', name: 'Tereza Malá' })
      assert.ok(namesake.kind === 'accepted')
      assert.equal(namesake.acceptance.outcome, 'new')
    }))

  it('does not bring back a person erased since the enrolment was written', () =>
    withRoster(async ({ accept, enrolments, person, roster }) => {
      let requestId = newRowId()
      await accept({ ...JAN, requestId })
      await roster.remove((await person(JAN.name)).id, AT)
      let people = await roster.listPeople()
      assert.deepEqual(await accept({ ...JAN, requestId }), { kind: 'erased' })
      assert.deepEqual(await roster.listPeople(), people)
      let { earlier } = await enrolments.lookUp({ ...JAN, requestId })
      assert.deepEqual(earlier, { kind: 'erased' })
    }))
})
