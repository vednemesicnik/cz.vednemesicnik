import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { describeFinding } from './finding.ts'
import { readSheetFiles, type Sheets } from './sheet-files.ts'
import { csvOf, sheetCells } from './test-sheets.ts'

/** Reads a folder with these files, and removes it. */
async function readFolder(files: Record<string, string | Uint8Array>): Promise<Sheets> {
  let directory = await mkdtemp(join(tmpdir(), 'fakturace-import-'))
  try {
    for (let [name, content] of Object.entries(files)) {
      await writeFile(join(directory, name), content)
    }
    return await readSheetFiles(directory)
  } finally {
    await rm(directory, { recursive: true })
  }
}

function problemsOf(sheets: Sheets): string[] {
  return Object.values(sheets).flatMap(({ problems }) => problems.map(describeFinding))
}

describe('the folder with the exported lists', () => {
  let cells = sheetCells()

  it('takes the names Google Sheets gives, with accents written either way', async () => {
    let sheets = await readFolder({
      'Evidence - Faktury.csv': csvOf('Faktury', cells.Faktury),
      'Nastavení.csv': csvOf('Nastavení', cells.Nastavení),
      'jiný soubor.txt': 'nic',
      ['Evidence - Odběratelé.csv'.normalize('NFD')]: csvOf('Odběratelé', cells.Odběratelé),
      ['Položky.csv'.normalize('NFD')]: csvOf('Položky', cells.Položky),
    })

    assert.deepEqual(problemsOf(sheets), [])
    assert.deepEqual(
      sheets.Faktury.rows.map(({ cells: row }) => row['Číslo faktury']),
      ['2027001', '2027003', '2027004'],
    )
    assert.equal(sheets.Položky.rows.length, 3)
  })

  it('names a list that is missing, there twice, or not readable', async () => {
    let sheets = await readFolder({
      'Faktury.csv': csvOf('Faktury', cells.Faktury),
      'Kopie - Faktury.csv': csvOf('Faktury', cells.Faktury),
      'Odběratelé.csv': Uint8Array.of(0x50, 0x4b, 0xff, 0xfe),
      'Položky.csv': '"nezavřená',
    })

    assert.deepEqual(problemsOf(sheets).toSorted(), [
      'Faktury: the folder has more than one file of it.',
      'Nastavení: the folder has no Nastavení.csv.',
      'Odběratelé: the file is not in UTF-8.',
      'Položky: the file is not CSV.',
    ])
  })
})
