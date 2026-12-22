import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { SheetRow } from './public/roster-sheets.ts'
import { planImport, sheetRoles } from './roster-import.ts'

const EDITOR = 'Redaktorka/redaktor'
const ILLUSTRATOR = 'Ilustrátorka/ilustrátor'
const ROLES = new Set([EDITOR, ILLUSTRATOR])

function contact(
  row: number,
  { emails = '', name = '', roles = EDITOR, state = 'V redakci' } = {},
): SheetRow {
  return { cells: { 'E-mail': emails, Jméno: name, Role: roles, Stav: state }, row }
}

function known(name: string, emails: string[], isInNewsroom = true) {
  return { emails, isInNewsroom, name }
}

function messages(rows: SheetRow[], roster: ReturnType<typeof known>[] = []) {
  return planImport(rows, roster, ROLES).reservations.map(
    ({ message, row }) => `${row}: ${message.replaceAll('\u00a0', ' ')}`,
  )
}

describe('the roles of the sheet', () => {
  it('stand in their order, one without a number last, each name once', () => {
    let role = (name: string, order: string, row: number): SheetRow => ({
      cells: {
        'Označení na webu': name === ILLUSTRATOR ? '' : 'Redakce',
        Pořadí: order,
        Role: name,
      },
      row,
    })
    assert.deepEqual(
      sheetRoles([role(ILLUSTRATOR, '', 2), role(EDITOR, '10', 3), role(EDITOR, '11', 4)]),
      [
        { name: EDITOR, webLabel: 'Redakce' },
        { name: ILLUSTRATOR, webLabel: ILLUSTRATOR },
      ],
    )
  })
})

describe('an import into an empty roster', () => {
  it('takes every role and address of a person and who is outside', () => {
    let plan = planImport(
      [
        contact(2, {
          emails: 'Ondrej@external.test; benes@external.test',
          name: 'Ondřej Beneš',
          roles: `${EDITOR}, ${ILLUSTRATOR}`,
        }),
        contact(3, { name: 'Alžběta Černá', roles: '', state: 'Mimo redakci' }),
        contact(4, { name: 'Jan Říha', state: 'Vyřazení bez odpovědi' }),
      ],
      [],
      ROLES,
    )
    assert.deepEqual(plan, {
      known: 0,
      people: [
        {
          emails: ['ondrej@external.test', 'benes@external.test'],
          isInNewsroom: true,
          name: 'Ondřej Beneš',
          roleNames: [EDITOR, ILLUSTRATOR],
        },
        { emails: [], isInNewsroom: false, name: 'Alžběta Černá', roleNames: [] },
        { emails: [], isInNewsroom: false, name: 'Jan Říha', roleNames: [EDITOR] },
      ],
      reservations: [],
    })
  })

  it('leaves out a row without a name or with one too long', () => {
    let rows = [contact(2, { emails: 'eva@external.test' }), contact(3, { name: 'á'.repeat(101) })]
    assert.deepEqual(messages(rows), [
      '2: Nepřevedeno. Chybí jméno.',
      '3: Nepřevedeno. Jméno má víc než 100 znaků.',
    ])
    assert.equal(planImport(rows, [], ROLES).people.length, 0)
  })

  it('takes a person without what it cannot keep and says all of it at the row', () => {
    let rows = [
      contact(2, {
        emails: 'eva, eva@external.test',
        name: 'Eva Adamová',
        roles: `Kameramanka/kameraman, ${EDITOR}, Zvukařka/zvukař`,
        state: 'Pauza',
      }),
      contact(3, { name: 'Jan Říha', roles: 'Kameramanka/kameraman', state: '' }),
    ]
    assert.deepEqual(messages(rows), [
      '2: Převedeno bez rolí „Kameramanka/kameraman“ a „Zvukařka/zvukař“. V listu Role chybějí. Převedeno bez adresy eva. Adresa nemá platný tvar. Převedeno se stavem Mimo redakci. Stav „Pauza“ se nepodařilo rozpoznat.',
      '3: Převedeno bez role „Kameramanka/kameraman“. V listu Role chybí. Převedeno se stavem Mimo redakci. V souboru stav chybí.',
    ])
    assert.deepEqual(planImport(rows, [], ROLES).people[0], {
      emails: ['eva@external.test'],
      isInNewsroom: false,
      name: 'Eva Adamová',
      roleNames: [EDITOR],
    })
  })

  it('takes one of two rows of one person, and two people who share an address', () => {
    let rows = [
      contact(2, { emails: 'novak@external.test', name: 'Jakub Novák' }),
      contact(3, { emails: 'novak@external.test', name: 'Lenka Nováková' }),
      contact(4, { emails: 'jiny@external.test, novak@external.test', name: 'Jakub Novák' }),
      contact(5, { name: 'Jan Říha' }),
      contact(6, { name: 'Jan Říha' }),
    ]
    assert.deepEqual(messages(rows), [
      '4: Nepřevedeno. Stejné jméno a adresu novak@external.test má i řádek 2.',
      '6: Nepřevedeno. Stejné jméno bez adresy má i řádek 5.',
    ])
    assert.equal(planImport(rows, [], ROLES).people.length, 3)
  })
})

describe('an import into a roster with people', () => {
  it('finds nobody new when the same sheet comes again', () => {
    let rows = [
      contact(2, { emails: 'novak@external.test', name: 'Jakub Novák' }),
      contact(3, { emails: 'novak@external.test', name: 'Lenka Nováková' }),
      contact(4, { name: 'Jan Říha' }),
    ]
    let first = planImport(rows, [], ROLES)
    assert.deepEqual(planImport(rows, first.people, ROLES), {
      known: 3,
      people: [],
      reservations: [],
    })
  })

  it('leaves to a person whom only a name or only an address points to', () => {
    let roster = [
      known('Eva Adamová', ['eva@external.test']),
      known('Jan Říha', ['r@external.test']),
    ]
    let rows = [
      contact(2, { emails: 'jina@external.test', name: 'Eva Adamová' }),
      contact(3, { emails: 'r@external.test', name: 'Jan Říha mladší' }),
    ]
    assert.deepEqual(messages(rows, roster), [
      '2: Nepřevedeno. V soupisce je stejné jméno s jinou e-mailovou adresou. Ověřte, jestli jde o stejného člověka.',
      '3: Nepřevedeno. Adresu r@external.test má v soupisce i Jan Říha. Ověřte, jestli jde o stejného člověka.',
    ])
  })

  it('leaves a namesake to a person when only one of the two has an address', () => {
    let roster = [known('Eva Adamová', []), known('Jan Říha', ['r@external.test'])]
    let rows = [
      contact(2, { emails: 'eva@external.test', name: 'Eva Adamová' }),
      contact(3, { name: 'Jan Říha' }),
      contact(4, { emails: 'riha@', name: 'Jan Říha' }),
    ]
    assert.deepEqual(messages(rows, roster), [
      '2: Nepřevedeno. V soupisce je stejné jméno bez e-mailové adresy. Ověřte, jestli jde o stejného člověka.',
      '3: Nepřevedeno. V soupisce je stejné jméno, ale v tabulce chybí e-mailová adresa. Ověřte, jestli jde o stejného člověka.',
      '4: Nepřevedeno. V soupisce je stejné jméno. Ověřte, jestli jde o stejného člověka.',
    ])
    assert.equal(planImport(rows, roster, ROLES).known, 0)
  })

  it('reports the second row of one person again, and counts the person once', () => {
    let rows = [
      contact(2, { emails: 'novak@external.test', name: 'Jakub Novák' }),
      contact(3, { emails: 'novak@external.test, j@external.test', name: 'Jakub Novák' }),
      contact(4, { name: 'Jakub Novák' }),
    ]
    let first = planImport(rows, [], ROLES)
    assert.equal(first.people.length, 2)
    let second = planImport(rows, first.people, ROLES)
    assert.equal(second.known, 2)
    assert.deepEqual(second.reservations, first.reservations)
    assert.deepEqual(messages(rows, first.people), [
      '3: Nepřevedeno. Stejné jméno a adresu novak@external.test má i řádek 2.',
    ])
  })

  it('says again what it left out of somebody it knows, but not a state put right since', () => {
    let row = contact(2, { name: 'Eva Adamová', roles: 'Kameramanka/kameraman', state: 'Pauza' })
    assert.deepEqual(messages([row], [known('Eva Adamová', [], true)]), [
      '2: Převedeno bez role „Kameramanka/kameraman“. V listu Role chybí.',
    ])
  })
})
