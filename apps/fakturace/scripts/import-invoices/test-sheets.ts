import { createHash } from 'node:crypto'

import type { InvoicePdf } from '../../app/gas/invoice-pdf.server.ts'
import { gasFailure } from '../../app/gas/signed-request.server.ts'
import type { SheetName } from './finding.ts'
import type { Sheets } from './sheet-files.ts'
import { readSheetTable, SHEET_COLUMNS } from './sheet-table.ts'

/* A made-up spreadsheet of three invoices: one paid, one unpaid and one cancelled. */

export type Cells = Record<string, string>

export const EDITOR_ACCOUNT = 'eva.vzorova@vednemesicnik.test'
export const EDITOR_NAME = 'Eva Vzorová'

export function invoiceCells(number: string, cells: Cells = {}): Cells {
  return {
    Celkem: '1 500,00',
    'Číslo faktury': number,
    'Datum splatnosti': '19. 1. 2027',
    'Datum vystavení': '5. 1. 2027',
    DIČ: '',
    'E-mail': 'ucetni@skola11.external.test',
    'ID souboru': `soubor-${number}`,
    IČO: '10000006',
    'Naposledy upraveno': '5. 1. 2027 10:15:00',
    Obec: 'Praha 4',
    Odběratel: 'ZŠ Příklad 11',
    'Odkaz na PDF': `https://drive.external.test/soubor-${number}`,
    PSČ: '000 06',
    Stav: 'Neuhrazeno',
    'Ulice a číslo': 'Příkladná 12',
    'Variabilní symbol': number,
    Vystavil: EDITOR_ACCOUNT,
    ...cells,
  }
}

export function itemCells(number: string, cells: Cells = {}): Cells {
  return {
    Celkem: '1 500,00',
    'Cena za jednotku': '750,00',
    'Číslo faktury': number,
    Jednotka: 'hod',
    Množství: '2',
    Popis: 'Kroužek školních médií',
    Pořadí: '1',
    ...cells,
  }
}

export function customerCells(cells: Cells = {}): Cells {
  return {
    'E-mail': 'hospodarka@skola11.external.test',
    IČO: '10000006',
    Název: 'ZŠ Příklad 11',
    Obec: 'Praha 4',
    PSČ: '000 06',
    'Ulice a číslo': 'Příkladná 12',
    ...cells,
  }
}

const SETTINGS: Cells = {
  'invoice.footer': 'Zapsáno ve spolkovém rejstříku.',
  'invoice.vatNote': 'Nejsme plátci DPH.',
  'supplier.accountNumber': '1000000001/0000',
  'supplier.city': 'Praha 1',
  'supplier.email': 'fakturace@vednemesicnik.test',
  'supplier.iban': 'CZ00 0000 0000 0010 0000 0001',
  'supplier.ico': '10000014',
  'supplier.name': 'Příkladný spolek, z. s.',
  'supplier.registration': 'L 00000',
  'supplier.street': 'Příkladná 1',
  'supplier.web': 'vednemesicnik.test',
  'supplier.zip': '000 01',
}

export type SheetCells = Record<SheetName, Cells[]>

/** The spreadsheet, or one with some of its lists replaced. */
export function sheetCells(lists: Partial<SheetCells> = {}): SheetCells {
  return {
    Faktury: [
      invoiceCells('2027001', { 'Datum úhrady': '12. 1. 2027', Stav: 'Uhrazeno' }),
      invoiceCells('2027003', { 'Naposledy upraveno': '9. 1. 2027 8:00:00', Stav: 'Storno' }),
      invoiceCells('2027004'),
    ],
    Nastavení: Object.entries(SETTINGS).map(([key, value]) => ({ Hodnota: value, Klíč: key })),
    Odběratelé: [customerCells()],
    Položky: [itemCells('2027001'), itemCells('2027003'), itemCells('2027004')],
    ...lists,
  }
}

/** A list as Google Sheets writes it into a CSV file. */
export function csvOf(sheet: SheetName, rows: readonly Cells[]): string {
  let columns: readonly string[] = SHEET_COLUMNS[sheet]
  let lines = [columns, ...rows.map((cells) => columns.map((column) => cells[column] ?? ''))]
  return lines
    .map((line) => line.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','))
    .join('\r\n')
}

export function sheetsOf(cells: SheetCells): Sheets {
  let table = (sheet: SheetName) => readSheetTable(sheet, csvOf(sheet, cells[sheet]))
  return {
    Faktury: table('Faktury'),
    Nastavení: table('Nastavení'),
    Odběratelé: table('Odběratelé'),
    Položky: table('Položky'),
  }
}

/** The PDF `drive` answers with for a file. */
export function pdfBytes(fileId: string): Buffer {
  return Buffer.from(`PDF ${fileId}`)
}

/** Drive with every file but the missing ones, and the files it was asked for. */
export function createDrive(missing: readonly string[] = []): {
  asked: string[]
  pdf: Pick<InvoicePdf, 'fetchPdf'>
} {
  let asked: string[] = []
  return {
    asked,
    pdf: {
      async fetchPdf(fileId) {
        asked.push(fileId)
        if (missing.includes(fileId)) return gasFailure('not_found')
        let bytes = pdfBytes(fileId)
        return {
          bytes: bytes.toString('base64'),
          fileId,
          fileUrl: `https://drive.external.test/${fileId}`,
          name: `Faktura ${fileId.replace('soubor-', '')}.pdf`,
          ok: true,
          sha256: createHash('sha256').update(bytes).digest('hex'),
        }
      },
    },
  }
}
