import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  conflictErrors,
  checkPerson,
  EMPTY_PERSON_NAME_MESSAGE,
  FUTURE_DATE_MESSAGE,
  INVALID_DATE_MESSAGE,
  LONG_PERSON_NAME_MESSAGE,
  NO_ROLE_MESSAGE,
  personFieldLabel,
  type PersonFieldError,
  type PersonInput,
  repeatedEmailMessage,
} from './roster-form.ts'

const TODAY = '2026-12-21'
const VALID: PersonInput = {
  emails: ['barbora.simkova@external.test'],
  joinedOn: TODAY,
  name: 'Barbora Šimková',
  roleIds: ['editor'],
}

function errorsOf(input: Partial<PersonInput>) {
  let check = checkPerson({ ...VALID, ...input }, TODAY)
  return check.ok ? [] : check.errors
}

describe('the form of a person', () => {
  it('keeps the name in single spaces, the addresses in lower case and each role once', () => {
    let check = checkPerson(
      {
        emails: ['', ' Barbora@External.test '],
        joinedOn: '',
        name: ' Barbora  Šimková ',
        roleIds: ['editor', 'editor'],
      },
      TODAY,
    )
    assert.deepEqual(check, {
      ok: true,
      person: {
        emails: ['barbora@external.test'],
        joinedOn: null,
        name: 'Barbora Šimková',
        roleIds: ['editor'],
      },
    })
  })

  it('keeps no invisible character of the name, and counts none', () => {
    let check = checkPerson({ ...VALID, name: 'Barbora Šim\u200bková' }, TODAY)
    assert.equal(check.ok && check.person.name, 'Barbora Šimková')
    assert.deepEqual(errorsOf({ name: `${'á'.repeat(100)}\u200b` }), [])
    assert.deepEqual(errorsOf({ name: '\u200b' }), [
      { key: 'name', message: EMPTY_PERSON_NAME_MESSAGE },
    ])
  })

  it('asks for a name of at most 100 characters and a role', () => {
    assert.deepEqual(errorsOf({ name: ' ', roleIds: [] }), [
      { key: 'name', message: EMPTY_PERSON_NAME_MESSAGE },
      { key: 'roles', message: NO_ROLE_MESSAGE },
    ])
    assert.deepEqual(errorsOf({ name: 'á'.repeat(100) }), [])
    assert.deepEqual(errorsOf({ name: 'á'.repeat(101) }), [
      { key: 'name', message: LONG_PERSON_NAME_MESSAGE },
    ])
  })

  it('names the field of a wrong or a repeated address by its number', () => {
    let errors = errorsOf({
      emails: ['one@external.test', '', 'ONE@external.test', 'two', 'three@external'],
    })
    assert.deepEqual(
      errors.map(({ key }) => key),
      ['email-3', 'email-4', 'email-5'],
    )
    assert.equal(errors[0]?.message, repeatedEmailMessage(1))
  })

  it('refuses a day that is not in the calendar or has not come yet', () => {
    assert.deepEqual(errorsOf({ joinedOn: '2026-02-30' }), [
      { key: 'joined-on', message: INVALID_DATE_MESSAGE },
    ])
    assert.deepEqual(errorsOf({ joinedOn: '2026-12-22' }), [
      { key: 'joined-on', message: FUTURE_DATE_MESSAGE },
    ])
  })

  it('numbers the only address in the summary by nothing', () => {
    assert.equal(personFieldLabel('email-1', 1), 'E-mail')
    assert.equal(personFieldLabel('email-1', 2), 'E-mail 1')
  })
})

describe('a person the roster cannot keep', () => {
  let plain = (errors: PersonFieldError[]) =>
    errors.map(({ key, message }) => [key, message.replaceAll('\u00a0', ' ')])

  it('hears whose each taken address is, at its own field', () => {
    let taken = [
      { email: 'alzbeta@external.test', isInNewsroom: false, name: 'Alžběta Černá' },
      { email: 'eva@external.test', isInNewsroom: true, name: 'Eva Adamová' },
    ]
    let typed = ['eva@external.test', 'nova@external.test', ' Alzbeta@external.test']
    assert.deepEqual(plain(conflictErrors({ kind: 'email-taken', taken }, typed)), [
      [
        'email-3',
        'Vyhledejte v soupisce jméno Alžběta Černá. Se stejnou adresou už je pod Mimo redakci. Pokud se člověk vrací, zvolte Vrátit do redakce.',
      ],
      [
        'email-1',
        'Vyhledejte v soupisce jméno Eva Adamová. Se stejnou adresou už je pod V redakci.',
      ],
    ])
  })

  it('hears of a namesake at the first address when neither has any', () => {
    let same = { isInNewsroom: true, name: 'Jan Říha' }
    assert.deepEqual(plain(conflictErrors({ kind: 'same-name', same }, [''])), [
      [
        'email-1',
        'Doplňte e-mail, pokud jde o jiného člověka. Jan Říha bez e-mailu už v soupisce je pod V redakci.',
      ],
    ])
  })
})
