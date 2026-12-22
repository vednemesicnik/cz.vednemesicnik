import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  accountsText,
  everyoneChosen,
  groupChipText,
  type InviteeChoice,
  isAddressShaped,
  previewText,
  tooManyText,
} from './invitees.ts'

describe('the shape of an address', () => {
  it('takes one of 254 characters and refuses a longer one', () => {
    let ending = '@external.test'
    assert.equal(isAddressShaped('e'.repeat(254 - ending.length) + ending), true)
    assert.equal(isAddressShaped('e'.repeat(255 - ending.length) + ending), false)
    assert.equal(isAddressShaped('e'.repeat(1_000_000) + ending), false)
  })
})

describe('the words of inviting more people (14l, 14m)', () => {
  let preview = (
    already: number,
    fresh: number,
    more: { groups?: number; invited?: number; left?: number } = {},
  ) =>
    previewText({
      already,
      fresh,
      groups: more.groups ?? 0,
      invited: more.invited ?? 9,
      remainingEmails: more.left ?? 300,
    })

  it('says whom the invitation goes to and who of the selection has it already', () => {
    assert.deepEqual(preview(0, 1), {
      note: 'Pozvaných pak bude 10 včetně vás.',
      title: 'Pozvánka odejde jednomu člověku',
    })
    assert.deepEqual(preview(2, 5), {
      note: 'Mezi pozvanými už jsou 2 lidé z výběru. Pozvaných pak bude 14 včetně vás.',
      title: 'Pozvánka odejde 5 lidem',
    })
    assert.deepEqual(preview(3, 0), {
      note: 'Všichni z výběru už mezi pozvanými jsou.',
      title: 'Pozvánka neodejde nikomu',
    })
  })

  it('says that a group has no members, never that they are invited already', () => {
    assert.deepEqual(preview(0, 0, { groups: 1 }), {
      note: 'Vybraná skupina je prázdná.',
      title: 'Pozvánka neodejde nikomu',
    })
    assert.equal(preview(0, 0, { groups: 2 }).note, 'Vybrané skupiny jsou prázdné.')
    /* Beside an empty group, somebody invited already is all the selection brings. */
    assert.equal(preview(1, 0, { groups: 1 }).note, 'Všichni z výběru už mezi pozvanými jsou.')
  })

  it('promises no e-mail past the sixty or the day', () => {
    assert.deepEqual(preview(1, 5, { invited: 57 }), {
      note: 'Mezi pozvanými už je 1 člověk z výběru. Přidat můžete ještě 3 lidi.',
      title: 'Vybráno je 5 nových lidí',
    })
    assert.deepEqual(preview(0, 2, { left: 1 }), {
      note: 'Dnes můžete poslat ještě 1 e-mail.',
      title: 'Vybráni jsou 2 noví lidé',
    })
    assert.equal(preview(0, 3, { invited: 57 }).title, 'Pozvánka odejde 3 lidem')
  })

  it('names the way round a group only when one is chosen', () => {
    assert.equal(
      tooManyText(57, false),
      'Přidejte nejvýš 3 nové lidi. Schůzka může mít nejvýš 60 pozvaných.',
    )
    assert.match(tooManyText(59, true), /nejvýš 1 nového člověka\. .*Místo skupiny můžete zadat/)
  })

  it('counts on a group’s chip who is invited already', () => {
    assert.equal(groupChipText(4, 0), '4 lidé')
    assert.equal(groupChipText(4, 1), '4 lidé · 1 už mezi pozvanými')
    assert.equal(groupChipText(4, 4), '4 lidé · všichni už mezi pozvanými')
  })
})

describe('everybody chosen', () => {
  it('counts a person once, chosen alone and through a group', () => {
    let choices: InviteeChoice[] = [
      { email: 'karel.cerny@vednemesicnik.test', kind: 'person', name: 'Karel Černý' },
      {
        email: 'web@vednemesicnik.test',
        kind: 'group',
        members: [
          { email: 'Karel.Cerny@vednemesicnik.test', name: 'Karel Černý' },
          { email: 'eva.kralova@vednemesicnik.test', name: 'Eva Králová' },
        ],
        name: 'Web',
      },
    ]
    assert.deepEqual(
      everyoneChosen(choices).map(({ email, viaGroup }) => [email, viaGroup]),
      [
        ['karel.cerny@vednemesicnik.test', null],
        ['eva.kralova@vednemesicnik.test', 'web@vednemesicnik.test'],
      ],
    )
  })
})

describe('accountsText (12a)', () => {
  it('promises the calendars of those on the domain, and tells a lone one that it is them', () => {
    assert.equal(
      accountsText(6, 3),
      '6 pozvaných má účet na doméně. Pokud sdílejí kalendář, uvidíte u termínů jejich obsazenost. 3 hosté hlasují přes osobní odkaz z e-mailu.',
    )
    assert.equal(
      accountsText(1, 1),
      '1 pozvaný má účet na doméně. Jste to vy. 1 host hlasuje přes osobní odkaz z e-mailu.',
    )
  })
})
