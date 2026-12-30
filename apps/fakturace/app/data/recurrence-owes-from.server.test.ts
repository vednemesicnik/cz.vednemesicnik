import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { nextIssueOn } from '../domain/recurrence.ts'
import { createInvoiceRepository } from './invoice-repository.server.ts'
import { AUTHOR, customer, emptyState, plan } from './test-data.server.ts'
import { openTestStore } from './test-repository.server.ts'

const FEBRUARY = Temporal.PlainDate.from('2026-02-01')
const JULY = Temporal.PlainDate.from('2026-07-28')
const OCTOBER = Temporal.PlainDate.from('2026-10-20')

/** A store whose day the test moves, and a customer to invoice. */
async function started() {
  let { database } = await openTestStore(emptyState())
  let clock = { day: JULY }
  let repository = createInvoiceRepository(database, () => clock.day)
  let { id: customerId } = await repository.createCustomer(customer(), AUTHOR)

  return {
    clock,
    /** The days of the invoices a run leaves today. */
    issueToday: async () =>
      (await repository.runDueRecurrences(clock.day)).map(({ issueDate }) => issueDate.toString()),
    repository,
    setUp: (overrides: Parameters<typeof plan>[0]) =>
      repository.createRecurrencePlan(customerId, plan(overrides), AUTHOR),
  }
}

describe('the days a standing order owes nothing for', () => {
  it('are those before it was set up, so its first invoice is the one the screen promised', async () => {
    let { clock, issueToday, setUp } = await started()
    let rule = await setUp({ startsOn: FEBRUARY })

    assert.deepEqual(await issueToday(), [])
    clock.day = nextIssueOn(rule, JULY)!
    assert.deepEqual(await issueToday(), ['2026-08-01'])
  })

  it('are not the day it is set up on', async () => {
    let { issueToday, setUp } = await started()
    await setUp({ startsOn: JULY })

    assert.deepEqual(await issueToday(), ['2026-07-28'])
  })

  it('are those of a pause', async () => {
    let { clock, issueToday, repository, setUp } = await started()
    let rule = await setUp({ startsOn: FEBRUARY })
    await repository.pauseRecurrence(rule.id, AUTHOR)
    clock.day = OCTOBER
    await repository.resumeRecurrence(rule.id, AUTHOR)

    assert.deepEqual(await issueToday(), [])
    clock.day = Temporal.PlainDate.from('2026-11-01')
    assert.deepEqual(await issueToday(), ['2026-11-01'])
  })

  it('are those a changed end or start would bring back', async () => {
    let { clock, issueToday, repository, setUp } = await started()
    let end = { kind: 'on-date', on: Temporal.PlainDate.from('2026-08-15') } as const
    let over = await setUp({ end, startsOn: FEBRUARY })
    let moved = await setUp({ startsOn: Temporal.PlainDate.from('2026-12-01') })
    clock.day = Temporal.PlainDate.from('2026-08-01')
    await issueToday()
    clock.day = OCTOBER
    await repository.updateRecurrencePlan(over.id, plan({ startsOn: FEBRUARY }), AUTHOR)
    await repository.updateRecurrencePlan(moved.id, plan({ startsOn: FEBRUARY }), AUTHOR)

    assert.deepEqual(await issueToday(), [])
  })

  it('are those another start would put in place of the day an outage missed', async () => {
    let { clock, issueToday, repository, setUp } = await started()
    let rule = await setUp({ startsOn: Temporal.PlainDate.from('2026-08-01') })
    clock.day = Temporal.PlainDate.from('2026-08-20')
    let moved = plan({ startsOn: Temporal.PlainDate.from('2026-08-15') })
    await repository.updateRecurrencePlan(rule.id, moved, AUTHOR)

    assert.deepEqual(await issueToday(), [])
  })

  it('are not the day it is switched on, nor one it issued for before the pause', async () => {
    let { clock, issueToday, repository, setUp } = await started()
    let rule = await setUp({ startsOn: FEBRUARY })
    clock.day = Temporal.PlainDate.from('2026-08-01')
    await repository.pauseRecurrence(rule.id, AUTHOR)
    await repository.resumeRecurrence(rule.id, AUTHOR)
    assert.deepEqual(await issueToday(), ['2026-08-01'])

    await repository.pauseRecurrence(rule.id, AUTHOR)
    await repository.resumeRecurrence(rule.id, AUTHOR)
    assert.deepEqual(await issueToday(), [])
  })

  it('are not those an outage missed, whatever else is changed meanwhile', async () => {
    let { clock, issueToday, repository, setUp } = await started()
    let rule = await setUp({ startsOn: FEBRUARY })
    clock.day = OCTOBER
    await repository.updateRecurrencePlan(
      rule.id,
      plan({ name: 'Kroužek', startsOn: FEBRUARY }),
      AUTHOR,
    )

    assert.deepEqual(await issueToday(), ['2026-10-01'])
  })
})
