import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'
import { optionalInstant, stamp } from '@vednemesicnik/server-kit/stamp.ts'
import type { Database, SqlStatement } from 'remix/data-table'
import { sql } from 'remix/data-table'

import type {
  RecurrenceAudit,
  RecurrenceEnd,
  RecurrenceId,
  RecurrenceItem,
  RecurrencePlan,
} from '../domain/recurrence.ts'
import type { Author } from '../domain/person.ts'
import { authorFrom } from './author-columns.ts'
import { repositoryError } from './invoice-repository.ts'
import {
  type RecurrenceItemsRow,
  recurrenceItems,
  type RecurrencePlansRow,
  recurrencePlans,
} from './schema.generated.ts'
import { dayFrom, storedDay } from './stored-day.ts'

/* A standing order between the domain and the two tables that hold it. */

function itemFrom(row: RecurrenceItemsRow): RecurrenceItem {
  return {
    description: row.description,
    position: row.position,
    quantity: row.quantity,
    unit: row.unit,
    unitPrice: row.unit_price,
  }
}

function endFrom(row: RecurrencePlansRow): RecurrenceEnd {
  if (row.end_kind === 'after-count' && row.end_count !== null) {
    return { count: row.end_count, kind: 'after-count' }
  }
  if (row.end_kind === 'on-date' && row.end_on !== null) {
    return { kind: 'on-date', on: Temporal.PlainDate.from(row.end_on) }
  }
  return { kind: 'when-switched-off' }
}

function markFrom(
  at: string | null,
  name: string | null,
  personId: string | null,
): { at: Temporal.Instant; by: Author } | null {
  return at === null ? null : { at: Temporal.Instant.from(at), by: authorFrom(name, personId) }
}

function auditFrom(at: string | null, personId: string | null): RecurrenceAudit | null {
  return at === null || personId === null
    ? null
    : { at: Temporal.Instant.from(at), by: { name: null, personId } }
}

function planFrom(row: RecurrencePlansRow, items: RecurrenceItem[]): RecurrencePlan {
  return {
    created: auditFrom(row.created_at, row.created_by_person_id),
    customerId: row.customer_id,
    end: endFrom(row),
    ended: markFrom(row.ended_at, row.ended_by, row.ended_by_person_id),
    id: row.id,
    issued: row.issued,
    items,
    lastIssuedOn: dayFrom(row.last_issued_on),
    name: row.name,
    orderNumber: row.order_number,
    outcome: row.outcome,
    owesFrom: dayFrom(row.owes_from),
    paused: markFrom(row.paused_at, row.paused_by, row.paused_by_person_id),
    period: row.period,
    startsOn: Temporal.PlainDate.from(row.starts_on),
    updated: auditFrom(row.updated_at, row.updated_by_person_id),
    waitingSince: optionalInstant(row.waiting_since),
  }
}

/** The standing orders a condition on `recurrence_plans` picks, in the order of writing. */
export async function readPlans(
  database: Database,
  condition: SqlStatement,
): Promise<RecurrencePlan[]> {
  let rows = readTableRows(
    recurrencePlans,
    await database.exec(sql`SELECT * FROM recurrence_plans WHERE ${condition} ORDER BY rowid`),
  )
  let itemRows = readTableRows(
    recurrenceItems,
    await database.exec(
      sql`SELECT * FROM recurrence_items
          WHERE recurrence_id IN (SELECT id FROM recurrence_plans WHERE ${condition})
          ORDER BY position`,
    ),
  )

  return rows.map((row) =>
    planFrom(row, itemRows.filter((item) => item.recurrence_id === row.id).map(itemFrom)),
  )
}

export async function findPlan(
  database: Database,
  id: RecurrenceId,
): Promise<RecurrencePlan | null> {
  return (await readPlans(database, sql`id = ${id}`))[0] ?? null
}

/** The standing order, or a refusal the user can read. */
export async function requirePlan(database: Database, id: RecurrenceId): Promise<RecurrencePlan> {
  let plan = await findPlan(database, id)
  if (plan === null) throw repositoryError('Takové opakování neexistuje.')
  return plan
}

/**
 * Stores a standing order as it is, new or known, in the transaction it is given. Its lines are
 * written anew, as an invoice's are.
 */
export async function writePlan(transaction: Database, plan: RecurrencePlan): Promise<void> {
  await transaction.query(recurrencePlans).upsert({
    created_at: plan.created === null ? null : stamp(plan.created.at),
    created_by_person_id: plan.created?.by.personId ?? null,
    customer_id: plan.customerId,
    end_count: plan.end.kind === 'after-count' ? plan.end.count : null,
    end_kind: plan.end.kind,
    end_on: plan.end.kind === 'on-date' ? plan.end.on.toString() : null,
    ended_at: plan.ended === null ? null : stamp(plan.ended.at),
    ended_by: plan.ended?.by.name ?? null,
    ended_by_person_id: plan.ended?.by.personId ?? null,
    id: plan.id,
    issued: plan.issued,
    last_issued_on: storedDay(plan.lastIssuedOn),
    name: plan.name,
    order_number: plan.orderNumber,
    outcome: plan.outcome,
    owes_from: storedDay(plan.owesFrom),
    paused_at: plan.paused === null ? null : stamp(plan.paused.at),
    paused_by: plan.paused?.by.name ?? null,
    paused_by_person_id: plan.paused?.by.personId ?? null,
    period: plan.period,
    starts_on: plan.startsOn.toString(),
    updated_at: plan.updated === null ? null : stamp(plan.updated.at),
    updated_by_person_id: plan.updated?.by.personId ?? null,
    waiting_since: plan.waitingSince === null ? null : stamp(plan.waitingSince),
  })

  await transaction.deleteMany(recurrenceItems, { where: { recurrence_id: plan.id } })
  for (let item of plan.items) {
    await transaction.create(recurrenceItems, {
      description: item.description,
      position: item.position,
      quantity: item.quantity,
      recurrence_id: plan.id,
      unit: item.unit,
      unit_price: item.unitPrice,
    })
  }
}

/** Forgets since when any rule waits for the signer's check. */
export async function forgetWaits(transaction: Database): Promise<void> {
  await transaction.exec(
    sql`UPDATE recurrence_plans SET waiting_since = NULL WHERE waiting_since IS NOT NULL`,
  )
}
