import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { conflictErrors, findConflict, type PersonConflict } from './person-conflict.ts'
import type { RosterPerson } from './roster.ts'

function person(name: string, rest: Partial<RosterPerson> = {}): RosterPerson {
  return {
    cameOn: null,
    changedAt: Temporal.Instant.from('2026-12-21T09:00:00Z'),
    changedBy: null,
    emails: [],
    id: name,
    isInNewsroom: true,
    joinedOn: null,
    leftOn: null,
    name,
    roles: [],
    ...rest,
  }
}

describe('whom the roster already has', () => {
  let eva = person('Eva Adamová', { emails: ['eva@vednemesicnik.test', 'eva@external.test'] })
  let jan = person('Jan Říha', { emails: ['jan@external.test'], isInNewsroom: false })
  let unknown = person('Petr Malý')

  it('says whose each taken address is, in the newsroom or outside it, whatever the name', () => {
    let emails = ['nova@external.test', 'jan@external.test', 'eva@external.test']
    for (let name of ['Jan Říha', 'Jana Nová']) {
      assert.deepEqual(findConflict([eva, jan, unknown], { emails, name }), {
        kind: 'email-taken',
        taken: [
          { email: 'jan@external.test', isInNewsroom: false, name: 'Jan Říha' },
          { email: 'eva@external.test', isInNewsroom: true, name: 'Eva Adamová' },
        ],
      })
    }
  })

  it('takes one name without an address on either side for one person', () => {
    let conflict = { kind: 'same-name', same: { isInNewsroom: true, name: 'Petr Malý' } }
    assert.deepEqual(findConflict([jan, unknown], { emails: [], name: 'Petr Malý' }), conflict)
    assert.deepEqual(findConflict([unknown], { emails: [], name: 'Petr Ma\u200blý' }), conflict)
    assert.equal(findConflict([unknown], { emails: [], name: 'Petr Maly' }), null)
  })

  it('lets a namesake be somebody else where one of them has an address', () => {
    assert.equal(findConflict([jan], { emails: ['riha@external.test'], name: 'Jan Říha' }), null)
    assert.equal(findConflict([jan], { emails: [], name: 'Jan Říha' }), null)
    assert.equal(
      findConflict([unknown], { emails: ['petr@external.test'], name: 'Petr Malý' }),
      null,
    )
  })
})

describe('what the form says of whom the roster already has', () => {
  let form = {
    emails: ['eva@external.test', 'nova@external.test', ' Jan@external.test'],
    hrefOf: ({ name }: { name: string }) => `/${name}`,
  }
  let textsOf = (conflict: PersonConflict, isNew: boolean) =>
    conflictErrors(conflict, { ...form, isNew }).map(({ key, message }) => {
      let parts = typeof message === 'string' ? [message] : message
      let text = parts.map((part) => (typeof part === 'string' ? part : `[${part.href}]`))
      return [key, text.join('').replaceAll('\u00a0', ' ')]
    })
  let taken: PersonConflict = {
    kind: 'email-taken',
    taken: [
      { email: 'jan@external.test', isInNewsroom: false, name: 'Jan Říha' },
      { email: 'eva@external.test', isInNewsroom: true, name: 'Eva Adamová' },
    ],
  }

  it('names the owner of each address at its own field, with a step for whoever it may be', () => {
    assert.deepEqual(textsOf(taken, true), [
      [
        'email-3',
        'Adresu už má v soupisce [/Jan Říha] (mimo redakci). Pokud se člověk vrací, zvolte u jména Vrátit do redakce. Jinak zadejte jinou adresu, nebo tuhle nejdřív v soupisce odeberte.',
      ],
      [
        'email-1',
        'Adresu už má v soupisce [/Eva Adamová] (v redakci). Pokud jde o téhož člověka, upravte jeho záznam. Jinak zadejte jinou adresu, nebo tuhle nejdřív v soupisce odeberte.',
      ],
    ])
  })

  it('offers no other record to somebody who has one', () => {
    assert.deepEqual(textsOf(taken, false)[0], [
      'email-3',
      'Adresu už má v soupisce [/Jan Říha] (mimo redakci). Zadejte jinou, nebo tuhle nejdřív v soupisce odeberte.',
    ])
  })

  it('asks for an address where a namesake has none either', () => {
    let same = { isInNewsroom: true, name: 'Petr Malý' }
    assert.deepEqual(textsOf({ kind: 'same-name', same }, true), [
      [
        'email-1',
        'Doplňte e-mail, pokud jde o jiného člověka. [/Petr Malý] bez e-mailu už v soupisce je pod V redakci.',
      ],
    ])
  })
})
