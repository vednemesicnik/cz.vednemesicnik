import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import type { CustomerId } from '../domain/customer.ts'
import { today } from '../domain/dates.ts'
import type { Invoice, Settings } from '../domain/invoice.ts'
import { DEFAULT_ISSUER_LABEL } from '../domain/invoice.ts'
import type { Author, Person, PersonAuthor } from '../domain/person.ts'
import type { RecurrenceId, RecurrencePlan, RecurrencePlanDraft } from '../domain/recurrence.ts'
import { dueIssueDate, SCHEDULER } from '../domain/recurrence.ts'
import { scheduledAct, type SignerCheck } from '../domain/scheduled-act.ts'
import { findCustomer, requireCustomer } from './customers.server.ts'
import { repositoryError } from './invoice-repository.ts'
import { readInvoices } from './invoice-rows.server.ts'
import type { Issuing } from './invoice-transitions.ts'
import {
  applyDraftReason,
  applyIssue,
  applyRecurrenceEnd,
  applyRecurrencePause,
  applyRecurrencePlanEdit,
  applyRecurrenceResume,
  applyRecurrenceRun,
  applyRecurrenceSource,
  buildDraft,
  buildRecurrencePlan,
  buildRecurringDraft,
} from './invoice-transitions.ts'
import { writeInvoice } from './invoice-writing.server.ts'
import { draftIssuer } from './issuing-parties.server.ts'
import { allocateNumber } from './number-ledger.server.ts'
import { findPerson } from './people.server.ts'
import { findPlan, readPlans, requirePlan, writePlan } from './recurrence-rows.server.ts'
import { customers, recurrencePlans } from './schema.generated.ts'
import { readSettings } from './settings.server.ts'
import { readInTurn, writeInTurn } from './turn.server.ts'

/** The standing orders and the invoices they write. */
export type RecurrenceStore = {
  /** Starts a new standing order against a customer. */
  createRecurrencePlan(
    id: CustomerId,
    draft: RecurrencePlanDraft,
    by: PersonAuthor,
  ): Promise<RecurrencePlan>
  /**
   * Throws away a rule that never did anything. One that has written an invoice is the record of
   * where that invoice came from, so it is ended and never deleted.
   */
  deleteRecurrencePlan(id: RecurrenceId): Promise<void>
  /**
   * Stops the plan for good, recording who and when. The row stays: the invoices it wrote have to
   * keep pointing somewhere.
   */
  endRecurrence(id: RecurrenceId, by: Author): Promise<RecurrencePlan>
  getRecurrencePlan(id: RecurrenceId): Promise<RecurrencePlan | null>
  /** One customer's standing orders, in name order: the panel down the left of their tab. */
  listCustomerRecurrencePlans(id: CustomerId): Promise<RecurrencePlan[]>
  /** Every plan there is, in the order of the customers' names. */
  listRecurrencePlans(): Promise<RecurrencePlan[]>
  /**
   * The invoices the scheduler issued that still have no document, oldest first: the process died
   * before the document was filed, or the service refused it. Cancelled ones need none.
   */
  listUnfiledRecurringInvoices(): Promise<Invoice[]>
  /**
   * Switches the plan off without discarding it, recording who and when. *"Pozastavení není
   * mazání."* `endRecurrence` is the half that cannot be taken back.
   */
  pauseRecurrence(id: RecurrenceId, by: Author): Promise<RecurrencePlan>
  /**
   * Whom an invoice due on `on` would be issued under, whose membership of the access groups the
   * scheduler asks about before it issues; `null` with nobody appointed and with nothing to issue.
   */
  findDueSigner(on: Temporal.PlainDate): Promise<Person | null>
  /** Puts a paused plan back to work. Nothing is written for the months it missed. */
  resumeRecurrence(id: RecurrenceId, by: PersonAuthor): Promise<RecurrencePlan>
  /**
   * One tick of the scheduler: writes the invoices due on `on`, and returns them.
   *
   * At most one for each plan, dated the day it was due rather than the day of the tick, and
   * idempotent: a second tick on the same day finds nothing outstanding. What `scheduledAct` leaves
   * for a person comes back as a draft that says why; any other comes back issued, with its number
   * spent. A plan that waits for the signer's check writes nothing and keeps since when it waits.
   *
   * It sends nothing. `5d` issues through a split button where delivery is a second act chosen
   * beside the first, so the caller delivers those that come back `issued` and then calls
   * `recordSent`, and the history says what left and not what was attempted.
   *
   * @param options.at The moment of the tick, which a wait is counted from.
   * @param options.signer What the check said of the person `findDueSigner` named, `null` when it
   *   named nobody. Appointed somebody else meanwhile, the tick issues nothing and the next one asks
   *   about them.
   */
  runDueRecurrences(
    on: Temporal.PlainDate,
    options?: { at?: Temporal.Instant; signer?: SignerCheck | null },
  ): Promise<Invoice[]>
  /**
   * Writes the editor's form over a plan. How many invoices it has produced and that somebody
   * switched it off are not the form's to send: see `applyRecurrencePlanEdit`.
   */
  updateRecurrencePlan(
    id: RecurrenceId,
    draft: RecurrencePlanDraft,
    by: PersonAuthor,
  ): Promise<RecurrencePlan>
}

/** One act on a standing order: reads it, applies the rule and stores what comes back. */
function changePlan(
  database: Database,
  id: RecurrenceId,
  change: (plan: RecurrencePlan) => RecurrencePlan,
): Promise<RecurrencePlan> {
  return writeInTurn(database, async (transaction) => {
    let changed = change(await requirePlan(transaction, id))
    await writePlan(transaction, changed)
    return changed
  })
}

/**
 * What the scheduler issues under: the person appointed in Settings, and the history keeps
 * `SCHEDULER`. With nobody appointed the document prints no signature strip (`Doklad 6e`) and is
 * issued all the same, an unsigned invoice being the lesser failure.
 */
function scheduledIssuing(signer: Person | null): Issuing {
  return {
    actor: SCHEDULER,
    label: signer?.issuerLabel ?? DEFAULT_ISSUER_LABEL,
    name: signer?.displayName ?? '',
    signature: signer?.signature ?? null,
  }
}

/** The person appointed to sign for the association. */
async function findSigner(
  database: Database,
  { signingPersonId }: Pick<Settings, 'signingPersonId'>,
): Promise<Person | null> {
  return signingPersonId === null ? null : findPerson(database, signingPersonId)
}

/** @param readToday The day a plan set up, changed or switched on now owes from. */
export function createRecurrenceStore(
  database: Database,
  readToday: () => Temporal.PlainDate = today,
): RecurrenceStore {
  return {
    createRecurrencePlan(id, draft, by) {
      return writeInTurn(database, async (transaction) => {
        await requireCustomer(transaction, id)
        let plan = buildRecurrencePlan(id, newRowId(), draft, by, readToday())
        await writePlan(transaction, plan)
        return plan
      })
    },

    deleteRecurrencePlan(id) {
      return writeInTurn(database, async (transaction) => {
        let plan = await requirePlan(transaction, id)
        if (plan.issued > 0) {
          throw repositoryError(
            'Opakování už vystavilo faktury — smazat nejde, ale můžete ho ukončit.',
          )
        }
        await transaction.delete(recurrencePlans, id)
      })
    },

    endRecurrence(id, by) {
      return changePlan(database, id, (plan) => applyRecurrenceEnd(plan, by))
    },

    findDueSigner(on) {
      return readInTurn(database, async () => {
        let signer = await findSigner(database, await readSettings(database))
        if (signer === null) return null

        let plans = await readPlans(database, sql`outcome = 'issued'`)
        return plans.some((plan) => dueIssueDate(plan, on) !== null) ? signer : null
      })
    },

    getRecurrencePlan(id) {
      return readInTurn(database, () => findPlan(database, id))
    },

    async listCustomerRecurrencePlans(id) {
      let plans = await readInTurn(database, () => readPlans(database, sql`customer_id = ${id}`))
      return plans.sort((left, right) => left.name.localeCompare(right.name, 'cs'))
    },

    async listRecurrencePlans() {
      let { plans, rows } = await readInTurn(database, async () => ({
        plans: await readPlans(database, sql`TRUE`),
        rows: await database.findMany(customers),
      }))
      let names = new Map(rows.map((row) => [row.id, row.name]))

      return plans.sort((left, right) =>
        (names.get(left.customerId) ?? '').localeCompare(names.get(right.customerId) ?? '', 'cs'),
      )
    },

    async listUnfiledRecurringInvoices() {
      let unfiled = await readInTurn(database, () =>
        readInvoices(
          database,
          sql`i.status IN ('issued', 'sent')
            AND EXISTS (
              SELECT 1 FROM invoice_events
              WHERE invoice_id = i.id AND kind = 'issued' AND by = ${SCHEDULER.name}
            )
            AND NOT EXISTS (SELECT 1 FROM document_versions WHERE invoice_id = i.id)`,
        ),
      )
      return unfiled.reverse()
    },

    pauseRecurrence(id, by) {
      return changePlan(database, id, (plan) => applyRecurrencePause(plan, by))
    },

    resumeRecurrence(id, by) {
      return changePlan(database, id, (plan) => applyRecurrenceResume(plan, by, readToday()))
    },

    /* One transaction over the whole tick: it can spend several numbers in one pass. */
    runDueRecurrences(on, { at = Temporal.Now.instant(), signer: check = null } = {}) {
      return writeInTurn(database, async (transaction) => {
        let written: Invoice[] = []
        let settings = await readSettings(transaction)
        let issuer = draftIssuer(settings)
        let person = await findSigner(transaction, settings)
        let isSignerChecked = person?.id === check?.personId
        let signer =
          person === null || check === null
            ? null
            : { name: person.displayName, standing: check.standing }

        for (let plan of await readPlans(transaction, sql`TRUE`)) {
          // Nobody writes an invoice to a customer the association has stopped dealing with.
          let customer = await findCustomer(transaction, plan.customerId)
          let dueOn = customer === null || customer.archived ? null : dueIssueDate(plan, on)
          if (customer === null || dueOn === null) {
            // Paused or moved to a later day while it waited: its next invoice waits a whole day.
            if (plan.waitingSince !== null) {
              await writePlan(transaction, { ...plan, waitingSince: null })
            }
            continue
          }
          if (plan.outcome === 'issued' && !isSignerChecked) continue

          let act = scheduledAct({ at, customer, plan, signer })
          if (act.kind === 'wait') {
            await writePlan(transaction, { ...plan, waitingSince: act.since })
            continue
          }

          let draft = buildRecurringDraft(plan, customer, dueOn, settings)
          let invoice = applyRecurrenceSource(
            buildDraft(draft, { actor: SCHEDULER, name: SCHEDULER.name }, newRowId(), issuer),
            plan,
          )
          if (act.kind === 'draft') {
            invoice = applyDraftReason(invoice, act)
          } else {
            let number = await allocateNumber(transaction, 'invoice', dueOn.year)
            invoice = applyIssue(invoice, scheduledIssuing(person), number)
          }

          await writeInvoice(transaction, invoice)
          // A plan that left a draft has had its day too, or tomorrow would write a second one.
          await writePlan(transaction, applyRecurrenceRun(plan, dueOn))
          written.push(invoice)
        }

        return written
      })
    },

    updateRecurrencePlan(id, draft, by) {
      return changePlan(database, id, (plan) =>
        applyRecurrencePlanEdit(plan, draft, by, readToday()),
      )
    },
  }
}
