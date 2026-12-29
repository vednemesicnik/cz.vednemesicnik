import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { nextIssueOn } from '../domain/recurrence.ts'
import { createSeedState } from './fixtures.server.ts'
import { isRepositoryError } from './invoice-repository.ts'
import {
  AUGUST,
  customer,
  emptyRepository,
  ISSUED_BY,
  issued,
  plan,
  planned,
  REFERENCE,
} from './test-data.server.ts'
import { createTestRepository } from './test-repository.server.ts'

describe('recurrence', () => {
  /*
   * The reason the number lives on the rule: nobody is there when the scheduler runs,
   * so an order typed once has to reach every invoice the rule ever writes.
   */
  it("stamps the rule's purchase order onto what the scheduler writes", async () => {
    let repository = await emptyRepository()
    let saved = await repository.createCustomer(customer(), ISSUED_BY)
    await repository.createRecurrencePlan(
      saved.id,
      plan({ orderNumber: 'OBJ‑2026‑114', startsOn: REFERENCE }),
    )

    let [written] = await repository.runDueRecurrences(REFERENCE)

    assert.equal(written?.orderNumber, 'OBJ‑2026‑114')
  })

  it('stores the plan against the customer, counting from zero', async () => {
    let { plan: stored } = await planned()

    assert.equal(stored.issued, 0)
    assert.equal(stored.lastIssuedOn, null)
    assert.equal(stored.paused, null)
    assert.equal(stored.items[0]?.unitPrice, 450000)
  })

  it('reads the plan back with its dates, not strings that look like dates', async () => {
    let { plan: created, repository } = await planned()

    let stored = await repository.getRecurrencePlan(created.id)

    // `instanceof`, not a string comparison: a store that serialises through JSON
    // hands back "2026-08-01" where the type promises a PlainDate, and comparing
    // `toString()` would happily agree with itself while the caller's next
    // `.add({ months: 1 })` throws.
    assert.ok(stored?.startsOn instanceof Temporal.PlainDate)
  })

  it('gives a customer with no standing order an empty list', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createCustomer(customer(), ISSUED_BY)

    assert.deepEqual(await repository.listCustomerRecurrencePlans(saved.id), [])
  })

  /*
   * The whole reason a plan has an id and a name of its own. The design's school is
   * billed for a club, a hall and a website at three different rhythms, listed side by
   * side — one plan per customer could hold one schedule and one price for all three.
   */
  describe('a customer can hold several standing orders', () => {
    it('keeps them apart, each with its own id', async () => {
      let repository = await emptyRepository()
      let saved = await repository.createCustomer(customer(), ISSUED_BY)

      let club = await repository.createRecurrencePlan(saved.id, plan({ name: 'Kroužek' }))
      let hall = await repository.createRecurrencePlan(
        saved.id,
        plan({ name: 'Nájem sálu', period: 'quarterly' }),
      )

      assert.notEqual(club.id, hall.id)
      assert.equal((await repository.getRecurrencePlan(hall.id))?.period, 'quarterly')
      assert.equal((await repository.getRecurrencePlan(club.id))?.period, 'monthly')
    })

    it('lists one customer’s plans by name, and nobody else’s', async () => {
      let repository = await emptyRepository()
      let saved = await repository.createCustomer(customer(), ISSUED_BY)
      let other = await repository.createCustomer(customer({ name: 'ZŠ Příklad 6' }), ISSUED_BY)
      await repository.createRecurrencePlan(saved.id, plan({ name: 'Web' }))
      await repository.createRecurrencePlan(saved.id, plan({ name: 'Kroužek' }))
      await repository.createRecurrencePlan(other.id, plan({ name: 'Cizí' }))

      assert.deepEqual(
        (await repository.listCustomerRecurrencePlans(saved.id)).map((one) => one.name),
        ['Kroužek', 'Web'],
      )
    })

    it('writes an invoice for every plan that is due, not just the first', async () => {
      let repository = await emptyRepository()
      let saved = await repository.createCustomer(customer(), ISSUED_BY)
      await repository.createRecurrencePlan(saved.id, plan({ name: 'Kroužek' }))
      await repository.createRecurrencePlan(saved.id, plan({ name: 'Nájem sálu' }))

      assert.equal((await repository.runDueRecurrences(AUGUST)).length, 2)
    })

    it('edits the one it was asked for and leaves the other alone', async () => {
      let repository = await emptyRepository()
      let saved = await repository.createCustomer(customer(), ISSUED_BY)
      let club = await repository.createRecurrencePlan(saved.id, plan({ name: 'Kroužek' }))
      let hall = await repository.createRecurrencePlan(saved.id, plan({ name: 'Nájem sálu' }))

      await repository.updateRecurrencePlan(club.id, plan({ name: 'Kroužek médií' }))

      assert.equal((await repository.getRecurrencePlan(club.id))?.name, 'Kroužek médií')
      assert.equal((await repository.getRecurrencePlan(hall.id))?.name, 'Nájem sálu')
    })

    it('switches every one of them off when the customer is archived', async () => {
      let repository = await emptyRepository()
      let saved = await repository.createCustomer(customer(), ISSUED_BY)
      await repository.createRecurrencePlan(saved.id, plan({ name: 'Kroužek' }))
      await repository.createRecurrencePlan(saved.id, plan({ name: 'Nájem sálu' }))

      await repository.setCustomerArchived(saved.id, true, ISSUED_BY)

      assert.ok(
        (await repository.listCustomerRecurrencePlans(saved.id)).every(
          (one) => one.paused?.by === ISSUED_BY,
        ),
      )
    })

    it('leaves an ended one as it is when the customer is archived', async () => {
      let repository = await emptyRepository()
      let saved = await repository.createCustomer(customer(), ISSUED_BY)
      let over = await repository.createRecurrencePlan(saved.id, plan({ name: 'Kroužek' }))
      let running = await repository.createRecurrencePlan(saved.id, plan({ name: 'Nájem sálu' }))
      let ended = await repository.endRecurrence(over.id, ISSUED_BY)

      let archived = await repository.setCustomerArchived(saved.id, true, ISSUED_BY)

      assert.equal(archived.archived, true)
      assert.deepEqual(await repository.getRecurrencePlan(over.id), ended)
      assert.equal((await repository.getRecurrencePlan(running.id))?.paused?.by, ISSUED_BY)
    })
  })

  it('refuses a plan with no name, because the panel lists it by one', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createCustomer(customer(), ISSUED_BY)

    await assert.rejects(
      () => repository.createRecurrencePlan(saved.id, plan({ name: '  ' })),
      isRepositoryError,
    )
  })

  /*
   * The pair the design draws in one panel: *pozastaveno* keeps the plan and can be
   * switched back on, *ukončeno* is final and stays only as a record. Before this
   * existed, a plan running "until switched off" had no way to be switched off that
   * did not read as temporary.
   */
  /*
   * `issuedBy === 'Plánovač'` was the only trace an invoice carried, and it stops being
   * an answer the moment a customer holds more than one plan: the design's list tags the
   * row *Opakovaná* and offers an action straight back to the rule.
   */
  describe('an invoice remembers the rule it came from', () => {
    it('points back at the plan that wrote it', async () => {
      let { plan: created, repository } = await planned()

      let [invoice] = await repository.runDueRecurrences(AUGUST)

      assert.equal(invoice?.recurrenceId, created.id)
    })

    it('points at the right one when the customer has several', async () => {
      let repository = await emptyRepository()
      let saved = await repository.createCustomer(customer(), ISSUED_BY)
      let club = await repository.createRecurrencePlan(saved.id, plan({ name: 'Kroužek' }))
      let hall = await repository.createRecurrencePlan(
        saved.id,
        plan({ name: 'Nájem sálu', startsOn: Temporal.PlainDate.from('2026-08-05') }),
      )

      let written = await repository.runDueRecurrences(Temporal.PlainDate.from('2026-08-05'))
      let sources = written.map((invoice) => invoice.recurrenceId).toSorted()

      assert.deepEqual(sources, [club.id, hall.id].toSorted())
    })

    it('survives a read back out of the store', async () => {
      let { plan: created, repository } = await planned()
      let [invoice] = await repository.runDueRecurrences(AUGUST)

      assert.equal((await repository.getInvoice(invoice!.id))?.recurrenceId, created.id)
    })

    it('leaves an invoice somebody wrote pointing at nothing', async () => {
      let { invoice } = await issued()

      assert.equal(invoice.recurrenceId, null)
    })

    /* A duplicate is new work — the design's word for it — and starts its own life. */
    it('does not carry the rule into a duplicate', async () => {
      let { plan: created, repository } = await planned()
      let [invoice] = await repository.runDueRecurrences(AUGUST)

      let copy = await repository.duplicateInvoice(invoice!.id, ISSUED_BY)

      assert.equal(invoice?.recurrenceId, created.id)
      assert.equal(copy.recurrenceId, null)
    })

    /* The plan can be ended; the invoice still has to say where it came from. */
    it('keeps pointing at a plan that has since been ended', async () => {
      let { plan: created, repository } = await planned()
      let [invoice] = await repository.runDueRecurrences(AUGUST)

      await repository.endRecurrence(created.id, ISSUED_BY)

      assert.equal((await repository.getInvoice(invoice!.id))?.recurrenceId, created.id)
    })
  })

  describe('ending a rule for good', () => {
    it('stops it writing anything, and says who stopped it', async () => {
      let { plan: created, repository } = await planned()

      let ended = await repository.endRecurrence(created.id, ISSUED_BY)

      assert.equal(ended.ended?.by, ISSUED_BY)
      assert.ok(ended.ended?.at instanceof Temporal.PlainDateTime)
      assert.deepEqual(await repository.runDueRecurrences(AUGUST), [])
    })

    it('keeps the record, and the lines it was billing', async () => {
      let { plan: created, customer: saved, repository } = await planned()

      await repository.endRecurrence(created.id, ISSUED_BY)

      let stored = await repository.getRecurrencePlan(created.id)
      assert.equal(stored?.items.length, 1)
      assert.equal((await repository.listCustomerRecurrencePlans(saved.id)).length, 1)
    })

    it('offers no more dates, because there are none', async () => {
      let { plan: created, repository } = await planned()

      let ended = await repository.endRecurrence(created.id, ISSUED_BY)

      assert.equal(nextIssueOn(ended, AUGUST), null)
    })

    it('does not rewrite who ended it when it is ended twice', async () => {
      let { plan: created, repository } = await planned()
      let first = await repository.endRecurrence(created.id, ISSUED_BY)

      let second = await repository.endRecurrence(created.id, 'Někdo jiný')

      assert.equal(second.ended?.by, ISSUED_BY)
      assert.equal(second.ended?.at.toString(), first.ended?.at.toString())
    })

    it('refuses to switch an ended plan back on', async () => {
      let { plan: created, repository } = await planned()
      await repository.endRecurrence(created.id, ISSUED_BY)

      await assert.rejects(() => repository.resumeRecurrence(created.id), isRepositoryError)
    })

    /* A paused plan being ended is the ordinary route; both steps stay on the record. */
    it('can end a plan that was paused, keeping both marks', async () => {
      let { plan: created, repository } = await planned()
      await repository.pauseRecurrence(created.id, ISSUED_BY)

      let ended = await repository.endRecurrence(created.id, 'Marek Vzorový')

      assert.equal(ended.paused?.by, ISSUED_BY)
      assert.equal(ended.ended?.by, 'Marek Vzorový')
    })
  })

  describe('deleting a rule', () => {
    it('throws away one that never issued anything', async () => {
      let { plan: created, customer: saved, repository } = await planned()

      await repository.deleteRecurrencePlan(created.id)

      assert.equal(await repository.getRecurrencePlan(created.id), null)
      assert.deepEqual(await repository.listCustomerRecurrencePlans(saved.id), [])
    })

    /*
     * Once a plan has written an invoice it is the record of where that invoice came
     * from, so the design offers *Smazat pravidlo* only for the one that "nikdy nic
     * nevystavilo". Ending it is the other door, and it keeps the record.
     */
    it('refuses to delete one that has already invoiced somebody', async () => {
      let { plan: created, repository } = await planned()
      await repository.runDueRecurrences(AUGUST)

      await assert.rejects(() => repository.deleteRecurrencePlan(created.id), isRepositoryError)
      assert.notEqual(await repository.getRecurrencePlan(created.id), null)
    })
  })

  it('refuses a plan with no items', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createCustomer(customer(), ISSUED_BY)

    await assert.rejects(
      () => repository.createRecurrencePlan(saved.id, plan({ items: [] })),
      isRepositoryError,
    )
  })

  /*
   * There is no day-of-the-month field to get wrong any more — the start date carries
   * it — so what is worth pinning down is that the start date is taken at its word,
   * day and all. A plan saved as starting on the 5th must not drift to the 1st.
   */
  it('takes the day the plan fires on from its start date', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createCustomer(customer(), ISSUED_BY)

    let stored = await repository.createRecurrencePlan(
      saved.id,
      plan({ startsOn: Temporal.PlainDate.from('2026-08-05') }),
    )

    assert.equal(stored.startsOn.toString(), '2026-08-05')
    assert.equal(
      nextIssueOn(stored, Temporal.PlainDate.from('2026-08-20'))?.toString(),
      '2026-09-05',
    )
  })

  describe('pausing', () => {
    /*
     * The design's reason, and the reason this is not a delete: "otázka 'proč
     * přestaly chodit faktury' přichází vždycky až za tři měsíce."
     */
    it('keeps the plan, with who switched it off and when', async () => {
      let { plan: created, repository } = await planned()

      let paused = await repository.pauseRecurrence(created.id, ISSUED_BY)

      assert.equal(paused.paused?.by, ISSUED_BY)
      assert.ok(paused.paused?.at instanceof Temporal.PlainDateTime)
      assert.equal(paused.items.length, 1, 'the rule itself is untouched')

      let reread = await repository.getRecurrencePlan(created.id)
      assert.equal(reread?.paused?.by, ISSUED_BY)
    })

    it('writes nothing while it is paused', async () => {
      let { plan: created, repository } = await planned()
      await repository.pauseRecurrence(created.id, ISSUED_BY)

      assert.deepEqual(await repository.runDueRecurrences(AUGUST), [])
    })

    it('does not rewrite who stopped it when it is paused twice', async () => {
      let { plan: created, repository } = await planned()
      let first = await repository.pauseRecurrence(created.id, ISSUED_BY)

      let second = await repository.pauseRecurrence(created.id, 'Někdo jiný')

      assert.equal(second.paused?.by, ISSUED_BY)
      assert.equal(second.paused?.at.toString(), first.paused?.at.toString())
    })

    it('starts writing again once it is resumed', async () => {
      let { plan: created, repository } = await planned()
      await repository.pauseRecurrence(created.id, ISSUED_BY)

      await repository.resumeRecurrence(created.id)

      assert.equal((await repository.runDueRecurrences(AUGUST)).length, 1)
    })
  })

  describe('saving a changed plan', () => {
    /* Raising a price is not a reason for "zbývá 9 z 12" to start again at twelve. */
    it('keeps the count of what has already gone out', async () => {
      let { plan: stored, repository } = await planned(
        {},
        { end: { count: 12, kind: 'after-count' } },
      )
      await repository.runDueRecurrences(AUGUST)

      let updated = await repository.updateRecurrencePlan(
        stored.id,
        plan({
          end: { count: 12, kind: 'after-count' },
          items: [
            {
              description: 'Vedení kroužku školních médií — {mesic} {rok}',
              position: 1,
              quantity: 1,
              unit: 'ks',
              unitPrice: 500000,
            },
          ],
        }),
      )

      assert.equal(updated.issued, 1)
      assert.equal(updated.lastIssuedOn?.toString(), '2026-08-01')
      assert.equal(updated.items[0]?.unitPrice, 500000)
    })

    it('does not restart a plan somebody switched off', async () => {
      let { plan: stored, repository } = await planned()
      await repository.pauseRecurrence(stored.id, ISSUED_BY)

      let updated = await repository.updateRecurrencePlan(
        stored.id,
        plan({ startsOn: Temporal.PlainDate.from('2026-08-05') }),
      )

      assert.equal(updated.paused?.by, ISSUED_BY)
      assert.equal(updated.startsOn.toString(), '2026-08-05')
    })

    it('replaces the lines rather than adding to them', async () => {
      let { plan: stored, repository } = await planned()

      let updated = await repository.updateRecurrencePlan(
        stored.id,
        plan({
          items: [{ description: 'Jediná', position: 1, quantity: 3, unit: 'h', unitPrice: 20000 }],
        }),
      )

      assert.equal(updated.items.length, 1)
      assert.equal(updated.items[0]?.description, 'Jediná')
    })
  })

  describe('listing the plans', () => {
    it('lists every plan there is, in customer name order', async () => {
      let repository = await emptyRepository()
      let second = await repository.createCustomer(customer({ name: 'Zámek Příklad' }), ISSUED_BY)
      let first = await repository.createCustomer(customer({ name: 'Archiv města' }), ISSUED_BY)
      await repository.createRecurrencePlan(second.id, plan())
      await repository.createRecurrencePlan(first.id, plan())

      assert.deepEqual(
        (await repository.listRecurrencePlans()).map((one) => one.customerId),
        [first.id, second.id],
      )
    })

    it('carries the seeded plans, running and paused', async () => {
      let repository = await createTestRepository(createSeedState(REFERENCE))
      let plans = await repository.listRecurrencePlans()

      assert.equal(plans.length, 2)
      assert.ok(plans.some((one) => one.paused === null))
      assert.ok(plans.some((one) => one.paused !== null))
    })
  })

  describe('the stored plan cannot be mutated through a returned object', () => {
    it('ignores changes made to a returned plan', async () => {
      let { plan: stored, repository } = await planned()
      // Read before the mutation below, or an implementation that leaked a reference
      // would rewrite the expected value too and the assertion would pass by accident.
      let price = stored.items[0]!.unitPrice

      stored.items[0]!.unitPrice = 1
      stored.items.push({
        description: 'Podvržená',
        position: 2,
        quantity: 1,
        unit: 'ks',
        unitPrice: 999,
      })
      stored.issued = 99

      let reread = await repository.getRecurrencePlan(stored.id)
      assert.equal(reread?.items.length, 1)
      assert.equal(reread?.items[0]?.unitPrice, price)
      assert.equal(reread?.issued, 0)
    })

    /*
     * The other direction, and the easier one to miss: the form's own object, still
     * in the caller's hand after the save. `end` is one small object, and holding on
     * to it rather than copying it would let a caller rewrite the rule that decides
     * when the association stops invoicing somebody.
     */
    it('ignores changes made to the draft that was handed in', async () => {
      let repository = await emptyRepository()
      let saved = await repository.createCustomer(customer(), ISSUED_BY)
      // Held separately so the mutation below goes *through* the reference the store
      // was given. Reassigning `submitted.end` would only swap the caller's own
      // pointer, and would pass against a store that kept the original object.
      let end = { count: 12, kind: 'after-count' as const }
      let submitted = plan({ end })
      let created = await repository.createRecurrencePlan(saved.id, submitted)

      end.count = 1
      submitted.items[0]!.unitPrice = 1

      let stored = await repository.getRecurrencePlan(created.id)
      assert.deepEqual(stored?.end, { count: 12, kind: 'after-count' })
      assert.equal(stored?.items[0]?.unitPrice, 450000)
    })
  })
})
