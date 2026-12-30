import {
  type PersonName,
  type PersonNames,
  readPersonNames,
  readPersonNamesByEmail,
} from '@vednemesicnik/server-kit/person-names.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { administers } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { recordSettingsChangesOf } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { stamp } from '@vednemesicnik/server-kit/stamp.ts'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { DEFAULT_ISSUER_LABEL, type IssuerLabel, type SignatureImage } from '../domain/invoice.ts'
import type { Person, PersonId } from '../domain/person.ts'
import { type PeopleRow, people } from './schema.generated.ts'
import { readInTurn, writeInTurn } from './turn.server.ts'

export type PeopleStore = {
  /** The person a session names, whose address it keeps as `recordSignIn` wrote it. */
  findPersonByEmail(email: string): Promise<Person | null>
  /** The person behind a sign-in, with the signature they have uploaded. */
  getPerson(id: PersonId): Promise<Person | null>
  /** What to call everybody an act is recorded under, by the ID of their row. */
  getPersonNames(): Promise<PersonNames>
  /** What to call somebody a change of Settings names by their address. */
  getPersonNamesByEmail(): Promise<(email: string) => PersonName>
  /** Everybody who has signed in, in name order: for naming who signs for the association. */
  listPeople(): Promise<Person[]>
  /**
   * Writes a sign-in: the row if the address has none, and the name given now, the
   * membership service's or Google's.
   *
   * Called only after the app has let the person in, so it decides nothing. The address is all a
   * sign-in is matched by: one handed on to a colleague hands on the row with its signature, and one
   * that changes starts a new row (log 0230).
   *
   * @param options.keepsKnownName Leaves a name already stored: while the membership service does
   *   not answer only Google's is at hand, and a document prints the directory's.
   */
  recordSignIn(
    email: string,
    displayName: string,
    when: Temporal.Instant,
    options?: { keepsKnownName?: boolean },
  ): Promise<Person>
  /**
   * Takes off somebody's signature for an administrator, as `savePersonSignature` does for its
   * owner. Taking off somebody else's is a change of Settings and is recorded as one. `false` when
   * `actor` administers no more, and nothing is written.
   */
  removeSignature(actor: string, id: PersonId): Promise<boolean>
  /** Stores the word a document this person issues prints in front of their name. */
  savePersonIssuerLabel(id: PersonId, issuerLabel: IssuerLabel): Promise<void>
  /**
   * Stores the signature a person signs with, or takes it off. The image itself has to be kept
   * already (`signatures.server.ts`); no document issued before changes with it.
   */
  savePersonSignature(id: PersonId, signature: SignatureImage | null): Promise<void>
  /**
   * Deletes the people nothing names and who set nothing (`security.md` § Personal data): no history,
   * version, customer, rule or change of Settings says they did something, not appointed to sign for
   * the association, no administrator, without a session, without a signature and under the word
   * everybody starts with. One first seen since `seenBefore` stays, as their session may not be
   * written yet.
   */
  sweepPeople(seenBefore: Temporal.Instant): Promise<void>
}

function personFrom(row: PeopleRow): Person {
  return {
    displayName: row.display_name,
    email: row.email,
    id: row.id,
    issuerLabel: row.issuer_label,
    signature: signatureFrom(row),
  }
}

/** The signature of a person or of an issuing party, whose columns the schema keeps in a pair. */
export function signatureFrom(
  row: Pick<PeopleRow, 'signature_file_name' | 'signature_key'>,
): SignatureImage | null {
  return row.signature_key === null || row.signature_file_name === null
    ? null
    : { fileName: row.signature_file_name, key: row.signature_key }
}

export function signatureColumns(
  signature: SignatureImage | null,
): Pick<PeopleRow, 'signature_file_name' | 'signature_key'> {
  return {
    signature_file_name: signature?.fileName ?? null,
    signature_key: signature?.key ?? null,
  }
}

export async function findPerson(database: Database, id: PersonId): Promise<Person | null> {
  let row = await database.find(people, id)
  return row === null ? null : personFrom(row)
}

export function createPeopleStore(database: Database): PeopleStore {
  return {
    async findPersonByEmail(email) {
      let row = await readInTurn(database, () => database.findOne(people, { where: { email } }))
      return row === null ? null : personFrom(row)
    },

    getPerson(id) {
      return readInTurn(database, () => findPerson(database, id))
    },

    getPersonNames() {
      return readInTurn(database, readPersonNames)
    },

    getPersonNamesByEmail() {
      return readInTurn(database, readPersonNamesByEmail)
    },

    async listPeople() {
      let rows = await readInTurn(database, () => database.findMany(people))
      return rows
        .map(personFrom)
        .sort((left, right) => left.displayName.localeCompare(right.displayName, 'cs'))
    },

    recordSignIn(typedEmail, displayName, when, { keepsKnownName = false } = {}) {
      let email = typedEmail.toLowerCase()

      return writeInTurn(database, async (transaction) => {
        let known = await transaction.findOne(people, { where: { email } })
        if (known !== null && keepsKnownName) return personFrom(known)
        if (known !== null) {
          return personFrom(
            await transaction.update(people, known.id, { display_name: displayName }),
          )
        }

        let created = await transaction.create(
          people,
          { display_name: displayName, email, first_seen_at: stamp(when), id: newRowId() },
          { returnRow: true },
        )
        return personFrom(created)
      })
    },

    removeSignature(actor, id) {
      return writeInTurn(database, async (transaction) => {
        if (!(await administers(transaction, actor))) return false

        let person = await findPerson(transaction, id)
        if (person === null || person.signature === null) return true

        await transaction.updateMany(people, signatureColumns(null), { where: { id } })
        if (person.email !== actor) {
          await recordSettingsChangesOf(transaction, {
            actor,
            at: Temporal.Now.instant(),
            changes: [{ field: 'signature', newValue: null, oldValue: person.email }],
          })
        }
        return true
      })
    },

    async savePersonIssuerLabel(id, issuerLabel) {
      await writeInTurn(database, (transaction) =>
        transaction.updateMany(people, { issuer_label: issuerLabel }, { where: { id } }),
      )
    },

    async savePersonSignature(id, signature) {
      await writeInTurn(database, (transaction) =>
        transaction.updateMany(people, signatureColumns(signature), { where: { id } }),
      )
    },

    async sweepPeople(seenBefore) {
      await writeInTurn(database, (transaction) =>
        transaction.exec(
          sql`DELETE FROM people
              WHERE first_seen_at < ${stamp(seenBefore)}
                AND signature_key IS NULL
                AND issuer_label = ${DEFAULT_ISSUER_LABEL}
                AND id NOT IN (
                  SELECT person_id FROM invoice_events WHERE person_id IS NOT NULL
                  UNION SELECT created_by_person_id FROM document_versions
                  WHERE created_by_person_id IS NOT NULL
                  UNION SELECT created_by_person_id FROM customers
                  WHERE created_by_person_id IS NOT NULL
                  UNION SELECT updated_by_person_id FROM customers
                  WHERE updated_by_person_id IS NOT NULL
                  UNION SELECT created_by_person_id FROM recurrence_plans
                  WHERE created_by_person_id IS NOT NULL
                  UNION SELECT updated_by_person_id FROM recurrence_plans
                  WHERE updated_by_person_id IS NOT NULL
                  UNION SELECT paused_by_person_id FROM recurrence_plans
                  WHERE paused_by_person_id IS NOT NULL
                  UNION SELECT ended_by_person_id FROM recurrence_plans
                  WHERE ended_by_person_id IS NOT NULL
                  UNION SELECT person_id FROM settings_changes
                )
                AND NOT EXISTS (SELECT 1 FROM settings WHERE signing_person_id = people.id)
                AND NOT EXISTS (SELECT 1 FROM administrators WHERE email = people.email)
                AND NOT EXISTS (SELECT 1 FROM sessions WHERE email = people.email)`,
        ),
      )
    },
  }
}
