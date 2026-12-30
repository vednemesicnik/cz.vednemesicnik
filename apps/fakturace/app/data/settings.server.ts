import { administers } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { recordSettingsChangesOf } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import type { Database } from 'remix/data-table'

import type { Settings } from '../domain/invoice.ts'
import type { PersonId } from '../domain/person.ts'
import { DEFAULT_UNITS, readUnits } from '../domain/public/units.ts'
import { changesOf } from '../domain/settings-fields.ts'
import { stampOpenDrafts } from './issuing-parties.server.ts'
import { findPerson } from './people.server.ts'
import { forgetWaits } from './recurrence-rows.server.ts'
import { type SettingsRow, settings as settingsTable } from './schema.generated.ts'
import { supplierColumns, supplierFrom } from './supplier-columns.ts'
import { readInTurn, writeInTurn } from './turn.server.ts'

export type SettingsStore = {
  /**
   * Appoints who signs for the association, or nobody (`null`). What waited for the check of the last
   * signer waits a day of its own for the new one's. Another signer than before is recorded among the
   * changes of Settings.
   *
   * @returns `not-admin` when `actor` administers no more and `gone` when the person does not exist;
   *   nothing is written then.
   */
  appointSigner(actor: string, id: PersonId | null): Promise<'appointed' | 'gone' | 'not-admin'>
  getSettings(): Promise<Settings>
  /**
   * Stores the settings `change` makes of the stored ones, and stamps every open draft with the
   * association's details as they then stand, both or neither: a draft is issued with the bank
   * account of that day.
   *
   * The settings are read in the turn that writes them, so two sections saved at once both stay.
   * What changed is recorded in the same turn, under `actor`. `null` when `actor` administers no
   * more, and nothing is written.
   */
  changeSettings(actor: string, change: (current: Settings) => Settings): Promise<Settings | null>
}

/**
 * The units out of the JSON the column holds. One that cannot be read gives the defaults, so that a
 * broken list of units does not close the whole app.
 */
function unitsFrom(stored: string): string[] {
  try {
    let parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return [...DEFAULT_UNITS]

    let units = readUnits(parsed.filter((entry) => typeof entry === 'string'))
    return units.length === 0 ? [...DEFAULT_UNITS] : units
  } catch {
    return [...DEFAULT_UNITS]
  }
}

function settingsFrom(row: SettingsRow): Settings {
  return {
    invoice: {
      dueDays: row.due_days,
      emailTemplate: row.email_template,
      footer: row.footer,
      qrOnInvoice: row.has_payment_qr,
      reminderTemplate: row.reminder_template,
      vatNote: row.vat_note,
    },
    signingPersonId: row.signing_person_id,
    supplier: supplierFrom(row),
    units: unitsFrom(row.units),
  }
}

export async function hasSettings(database: Database): Promise<boolean> {
  return (await database.find(settingsTable, 1)) !== null
}

export async function readSettings(database: Database): Promise<Settings> {
  let row = await database.find(settingsTable, 1)
  if (row === null) throw new Error('The settings row is missing: the database was not prepared.')
  return settingsFrom(row)
}

export async function writeSettings(transaction: Database, settings: Settings): Promise<void> {
  await transaction.query(settingsTable).upsert({
    due_days: settings.invoice.dueDays,
    email_template: settings.invoice.emailTemplate,
    footer: settings.invoice.footer,
    has_payment_qr: settings.invoice.qrOnInvoice,
    id: 1,
    reminder_template: settings.invoice.reminderTemplate,
    signing_person_id: settings.signingPersonId,
    units: JSON.stringify(readUnits(settings.units)),
    vat_note: settings.invoice.vatNote,
    ...supplierColumns(settings.supplier),
  })
}

/** Writes the settings and stamps every open draft with them, in the transaction it is given. */
export async function storeSettings(transaction: Database, next: Settings): Promise<Settings> {
  await writeSettings(transaction, next)
  let saved = await readSettings(transaction)
  await stampOpenDrafts(transaction, saved)
  return saved
}

export function createSettingsStore(database: Database): SettingsStore {
  return {
    appointSigner(actor, id) {
      return writeInTurn(database, async (transaction) => {
        if (!(await administers(transaction, actor))) return 'not-admin'
        let signer = id === null ? null : await findPerson(transaction, id)
        if (id !== null && signer === null) return 'gone'

        let { signingPersonId: formerId } = await readSettings(transaction)
        if (formerId === id) return 'appointed'

        let former = formerId === null ? null : await findPerson(transaction, formerId)
        await transaction.update(settingsTable, 1, { signing_person_id: id })
        await forgetWaits(transaction)
        await recordSettingsChangesOf(transaction, {
          actor,
          at: Temporal.Now.instant(),
          changes: [
            { field: 'signer', newValue: signer?.email ?? null, oldValue: former?.email ?? null },
          ],
        })
        return 'appointed'
      })
    },

    changeSettings(actor, change) {
      return writeInTurn(database, async (transaction) => {
        if (!(await administers(transaction, actor))) return null

        let stored = await readSettings(transaction)
        let saved = await storeSettings(transaction, change(stored))
        await recordSettingsChangesOf(transaction, {
          actor,
          at: Temporal.Now.instant(),
          changes: changesOf(stored, saved),
        })
        return saved
      })
    },

    getSettings() {
      return readInTurn(database, readSettings)
    },
  }
}
