import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  checkSheetFile,
  MAX_SHEET_SIZE,
  readSheet,
  type SheetKind,
  UNREADABLE_SHEET_MESSAGE,
} from './roster-sheets.ts'

function read(kind: SheetKind, text: string) {
  return readSheet(kind, new TextEncoder().encode(text))
}

function plain(text: string | null): string | null {
  return text === null ? null : text.replaceAll('\u00a0', ' ')
}

function refusal(kind: SheetKind, text: string): string | null {
  let check = read(kind, text)
  return check.ok ? null : plain(check.message)
}

const HEADINGS = 'Jméno,Role,E-mail,Telefon,Poznámka,Stav'

describe('a chosen file', () => {
  it('has to be a CSV file of at most 1 MB', () => {
    assert.equal(checkSheetFile('contacts', { name: 'Redakce - Kontakty.CSV', size: 10 }), null)
    assert.equal(
      plain(checkSheetFile('contacts', { name: 'Redakce.xlsx', size: 10 })),
      'Vyberte soubor CSV. Tento má příponu xlsx.',
    )
    assert.equal(
      checkSheetFile('roles', { name: 'Redakce', size: 10 }),
      'Vyberte soubor CSV. Tento soubor nemá příponu.',
    )
    assert.equal(
      plain(checkSheetFile('roles', { name: 'role.csv', size: MAX_SHEET_SIZE + 1 })),
      'Vyberte soubor s listem Role o velikosti nejvýš 1 MB.',
    )
  })
})

describe('a list of the sheet', () => {
  it('gives the columns the import reads with the row number of the sheet', () => {
    assert.deepEqual(
      read(
        'contacts',
        `${HEADINGS}\n,,,,,V redakci\n Eva  Adamová,,eva@external.test,111,"dvě\nřádky",V redakci\n`,
      ),
      {
        ok: true,
        rows: [
          {
            cells: {
              'E-mail': 'eva@external.test',
              Jméno: 'Eva Adamová',
              Role: '',
              Stav: 'V redakci',
            },
            row: 3,
          },
        ],
      },
    )
  })

  it('is refused by the columns it lacks, as a swapped file is', () => {
    assert.equal(
      refusal('contacts', 'Jméno,Role,E-mail\nEva,,'),
      'Vyberte soubor s listem Kontakty. V tomto souboru chybí sloupec Stav.',
    )
    assert.equal(
      refusal('roles', `${HEADINGS}\nEva,,,,,`),
      'Vyberte soubor s listem Role. V tomto souboru chybí sloupce Označení na webu a Pořadí.',
    )
  })

  it('is refused with nobody on it', () => {
    assert.equal(
      refusal('contacts', `${HEADINGS}\n,,,,,V redakci\n`),
      'Vyberte soubor s listem Kontakty, ve kterém je aspoň jeden člověk.',
    )
    assert.equal(
      refusal('roles', 'Role,Označení na webu,Pořadí\n'),
      'Vyberte soubor s listem Role, ve kterém je aspoň jedna role.',
    )
  })

  it('is refused when it is not UTF-8 or not CSV', () => {
    assert.deepEqual(readSheet('contacts', new Uint8Array([0x50, 0x4b, 0xff, 0xfe])), {
      message: UNREADABLE_SHEET_MESSAGE,
      ok: false,
    })
    assert.equal(refusal('contacts', 'Jméno,"Role'), UNREADABLE_SHEET_MESSAGE)
  })
})
