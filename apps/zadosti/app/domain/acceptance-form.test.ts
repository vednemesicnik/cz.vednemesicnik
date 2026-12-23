import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { ACCEPT_FIELDS, acceptChoices, NEW_PERSON, parseAcceptForm } from './acceptance-form.ts'
import type { RosterLookup, RosterPerson } from './roster.ts'

const WRITER = { id: 'crole1', name: 'Redaktorka/redaktor' }
const PHOTOGRAPHER = { id: 'crole2', name: 'Fotografka/fotograf' }

const PETR: RosterPerson = {
  emails: ['petr.maly@external.test'],
  id: 'cpetr',
  isInNewsroom: true,
  joinedOn: null,
  leftOn: null,
  match: 'name',
  name: 'Petr Malý',
  roles: [WRITER.name],
}
const GONE: RosterPerson = { ...PETR, id: 'cgone', isInNewsroom: false, match: 'email' }

function lookupOf(...people: RosterPerson[]): RosterLookup {
  return { earlier: null, people, roles: [WRITER, PHOTOGRAPHER] }
}

function formOf(choice: string | null, roleIds: string[], seen: string[]): FormData {
  let form = new FormData()
  if (choice !== null) form.set(ACCEPT_FIELDS.person, choice)
  for (let id of roleIds) form.append(ACCEPT_FIELDS.role, id)
  for (let id of seen) form.append(ACCEPT_FIELDS.seen, id)
  return form
}

describe('acceptChoices', () => {
  it('asks only where there is more than one choice', () => {
    assert.deepEqual(acceptChoices(lookupOf()), { ids: [NEW_PERSON], only: NEW_PERSON })
    assert.deepEqual(acceptChoices(lookupOf(PETR)), { ids: ['cpetr', NEW_PERSON], only: null })
  })

  it('offers only whoever has the address, by the same name or another', () => {
    for (let match of ['both', 'email'] as const) {
      let owner: RosterPerson = { ...GONE, match }
      assert.deepEqual(acceptChoices(lookupOf(owner)), { ids: ['cgone'], only: 'cgone' })
      assert.deepEqual(acceptChoices(lookupOf(owner, PETR)), { ids: ['cgone'], only: 'cgone' })
    }
  })
})

describe('parseAcceptForm', () => {
  it('reads who is accepted and in which roles', () => {
    let read = parseAcceptForm(formOf('cgone', ['crole2'], ['cgone']), lookupOf(GONE))
    let values = { choice: 'cgone', roleIds: ['crole2'] }
    assert.deepEqual(read, { form: { errors: {}, values }, kind: 'read' })
  })

  it('asks for a role from everybody but a member who has one', () => {
    let cases: [RosterPerson | null, boolean][] = [
      [null, true],
      [GONE, true],
      [{ ...PETR, roles: [] }, true],
      [PETR, false],
    ]
    for (let [person, isRoleNeeded] of cases) {
      let people = person === null ? [] : [person]
      let form = formOf(
        person?.id ?? NEW_PERSON,
        [],
        people.map(({ id }) => id),
      )
      let { errors } = parseAcceptForm(form, lookupOf(...people)).form
      assert.deepEqual(errors, isRoleNeeded ? { roles: 'missing' } : {})
    }
  })

  it('asks who is accepted and keeps the roles', () => {
    let read = parseAcceptForm(formOf(null, ['crole1'], ['cpetr']), lookupOf(PETR))
    assert.deepEqual(read.form, {
      errors: { person: 'missing' },
      values: { choice: null, roleIds: ['crole1'] },
    })
    let namesake: RosterPerson = { ...GONE, match: 'name' }
    let without = parseAcceptForm(formOf(null, [], ['cgone']), lookupOf(namesake))
    assert.deepEqual(without.form.errors, { person: 'missing', roles: 'missing' })
  })

  it('chooses nobody once the roster offers something else, and keeps the roles it still has', () => {
    let both: RosterPerson = { ...PETR, match: 'both' }
    let cases: [FormData, RosterLookup][] = [
      /* Somebody new matches, or nobody any more. */
      [formOf(NEW_PERSON, ['crole1'], []), lookupOf(PETR)],
      [formOf('cpetr', ['crole1'], ['cpetr']), lookupOf()],
      /* The one left is not who was chosen, or nobody was. */
      [formOf(NEW_PERSON, ['crole1'], ['cpetr']), lookupOf(both)],
      [formOf(null, ['crole1'], ['cpetr']), lookupOf(both)],
      /* A namesake or a new person was chosen, and the address has an owner by now. */
      [formOf('cpetr', ['crole1'], ['cpetr', 'cgone']), lookupOf(GONE, PETR)],
      [formOf(NEW_PERSON, ['crole1'], []), lookupOf(GONE)],
      /* A role is gone. */
      [formOf('cpetr', ['crole1', 'crole9'], ['cpetr']), lookupOf(PETR)],
    ]
    for (let [form, lookup] of cases) {
      let values = { choice: null, roleIds: ['crole1'] }
      assert.deepEqual(parseAcceptForm(form, lookup), {
        form: { errors: {}, values },
        kind: 'changed',
      })
    }
  })
})
