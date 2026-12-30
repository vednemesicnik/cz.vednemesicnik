import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { CustomerDraft } from '../domain/customer.ts'
import { namedAuthor } from '../domain/person.ts'
import { createSeedState } from './fixtures.server.ts'
import { AUTHOR, draft, EDITOR, emptyRepository, REFERENCE } from './test-data.server.ts'
import { createTestRepository } from './test-repository.server.ts'

describe('customers', () => {
  /** A record with every field the *Údaje* tab can set, so nothing is left to a default. */
  function detailed(overrides: Partial<CustomerDraft> = {}): CustomerDraft {
    return {
      ccEmail: 'reditelka@skola11.external.test',
      city: 'Brno',
      contactName: 'Klára Vzorová',
      delivery: 'post',
      dueDays: 21,
      email: 'ucetni@skola11.external.test',
      founder: '',
      identificationNumber: '10000007',
      name: 'ZŠ Příklad 11',
      note: 'Fakturovat po pololetí.',
      payment: 'cash',
      phone: '000 000 002',
      rounding: 'crowns',
      street: 'Příkladná 11',
      taxNumber: '',
      zip: '000 11',
      ...overrides,
    }
  }

  /*
   * The point of storing it: `total` is the amount due, so everything downstream —
   * what is outstanding, what the QR code asks for, what a payment is matched
   * against — is the rounded figure without knowing rounding exists.
   */
  it('keeps the payment method and the route across a round trip', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createDraft(draft({ delivery: 'print', payment: 'cash' }), EDITOR)

    let read = await repository.getInvoice(saved.id)

    assert.equal(read?.payment, 'cash')
    assert.equal(read?.delivery, 'print')
  })

  /*
   * The whole reason the invoice carries its own copy. Correcting somebody's standing
   * preference is an ordinary thing to do; restating what an issued tax document asked
   * for is not, and nothing in the app would show it had happened.
   */
  it('leaves an issued invoice alone when the customer changes how they pay', async () => {
    let repository = await emptyRepository()
    let customer = await repository.createCustomer(detailed({ payment: 'cash' }), AUTHOR)
    let created = await repository.createDraft(
      draft({ customerId: customer.id, payment: 'cash' }),
      EDITOR,
    )
    let invoice = await repository.issueInvoice(created.id, EDITOR)

    await repository.updateCustomer(customer.id, detailed({ payment: 'bank' }), AUTHOR)

    assert.equal((await repository.getInvoice(invoice.id))?.payment, 'cash')
  })

  it('makes the rounded figure the amount due, not a way of printing it', async () => {
    let repository = await emptyRepository()
    let lines = [
      {
        description: 'Práce',
        position: 1,
        quantity: 1,
        total: 839960,
        unit: 'ks',
        unitPrice: 839960,
      },
    ]

    let saved = await repository.createDraft(draft({ items: lines, rounding: 'crowns' }), EDITOR)

    let read = await repository.getInvoice(saved.id)
    assert.equal(read?.total, 840000)
    assert.equal(read?.rounding, 'crowns')
  })

  it('leaves the sum alone on an invoice that does not round', async () => {
    let repository = await emptyRepository()
    let lines = [
      {
        description: 'Práce',
        position: 1,
        quantity: 1,
        total: 839960,
        unit: 'ks',
        unitPrice: 839960,
      },
    ]

    let saved = await repository.createDraft(draft({ items: lines }), EDITOR)

    assert.equal((await repository.getInvoice(saved.id))?.total, 839960)
  })

  /* Editing must re-round: a line changed is a total changed, and half of one is a bug. */
  it('rounds again when the lines are edited', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createDraft(draft({ rounding: 'crowns' }), EDITOR)

    let edited = await repository.updateInvoice(
      saved.id,
      draft({
        items: [
          {
            description: 'Práce',
            position: 1,
            quantity: 1,
            total: 12345,
            unit: 'ks',
            unitPrice: 12345,
          },
        ],
        rounding: 'crowns',
      }),
      AUTHOR,
    )

    assert.equal(edited.total, 12300)
  })

  it('carries a purchase order onto the document and back', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createDraft(draft({ orderNumber: 'OBJ‑2026‑114' }), EDITOR)

    assert.equal((await repository.getInvoice(saved.id))?.orderNumber, 'OBJ‑2026‑114')
  })

  it('keeps every field of the details tab across a round trip', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createCustomer(detailed(), AUTHOR)

    let read = await repository.getCustomer(saved.id)

    assert.equal(read?.contactName, 'Klára Vzorová')
    assert.equal(read?.delivery, 'post')
    assert.equal(read?.payment, 'cash')
    assert.equal(read?.dueDays, 21)
  })

  /*
   * The whole worth of *Založeno* is that nobody typed it, which is why the draft has
   * no field for it and the repository takes a name of its own.
   */
  it('stamps who created the record, and when', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createCustomer(detailed(), namedAuthor('Marek Vzorový'))

    assert.deepEqual(saved.created?.by, namedAuthor('Marek Vzorový'))
    assert.ok(saved.created?.on instanceof Temporal.PlainDate)
    // Stamped too, so "Změněno" never reads as untouched on a record somebody typed.
    assert.deepEqual(saved.updated?.by, namedAuthor('Marek Vzorový'))
  })

  it('moves Změněno on an edit and leaves Založeno where it was', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createCustomer(detailed(), namedAuthor('Marek Vzorový'))

    let edited = await repository.updateCustomer(
      saved.id,
      detailed({ dueDays: 30 }),
      namedAuthor('Eva Vzorová'),
    )

    assert.deepEqual(edited.created, saved.created)
    assert.deepEqual(edited.updated?.by, namedAuthor('Eva Vzorová'))
  })

  describe('an address filled in', () => {
    const PARTY = {
      city: '',
      identificationNumber: '10000007',
      name: 'ZŠ Příklad 11',
      street: '',
      taxNumber: '',
      zip: '',
    }

    async function drafted(party: Partial<typeof PARTY> = {}) {
      let repository = await emptyRepository()
      let saved = await repository.createCustomer(
        detailed({ city: '', street: '', zip: '' }),
        AUTHOR,
      )
      let invoice = await repository.createDraft(
        draft({ customer: { ...PARTY, ...party }, customerId: saved.id }),
        EDITOR,
      )
      return { invoice, repository, saved }
    }

    it('goes onto a draft written without it, which can then be issued', async () => {
      let { invoice, repository, saved } = await drafted()
      await assert.rejects(
        () => repository.issueInvoice(invoice.id, EDITOR),
        /chybí ulice, obec, PSČ/,
      )

      await repository.updateCustomer(saved.id, detailed(), AUTHOR)

      let read = await repository.getInvoice(invoice.id)
      assert.deepEqual(read?.customer, {
        ...PARTY,
        city: 'Brno',
        street: 'Příkladná 11',
        zip: '000 11',
      })
      assert.equal((await repository.issueInvoice(invoice.id, EDITOR)).status, 'issued')
    })

    it('reaches a draft after other corrections of the customer', async () => {
      let { invoice, repository, saved } = await drafted()
      let steps = [
        { city: '', name: 'ZŠ Příklad 12', street: '', zip: '' },
        { city: '', name: 'ZŠ Příklad 12', street: 'Příkladná 1', zip: '' },
        { name: 'ZŠ Příklad 12' },
      ]
      for (let step of steps) await repository.updateCustomer(saved.id, detailed(step), AUTHOR)

      let read = await repository.getInvoice(invoice.id)
      assert.equal(read?.customer.name, 'ZŠ Příklad 12')
      assert.equal(read?.customer.street, 'Příkladná 11')
    })

    it('leaves a draft somebody typed another street into', async () => {
      let { invoice, repository, saved } = await drafted({ street: 'Příkladná 99' })

      await repository.updateCustomer(saved.id, detailed(), AUTHOR)

      let read = await repository.getInvoice(invoice.id)
      assert.equal(read?.customer.street, 'Příkladná 99')
      assert.equal(read?.customer.zip, '')
    })

    it('leaves a draft whose own address is whole', async () => {
      let whole = { city: 'Praha 1', street: 'Příkladná 3', zip: '000 03' }
      let { invoice, repository, saved } = await drafted(whole)

      await repository.updateCustomer(saved.id, detailed(), AUTHOR)

      assert.deepEqual((await repository.getInvoice(invoice.id))?.customer, { ...PARTY, ...whole })
    })
  })

  it('deletes a customer nobody ever billed', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createCustomer(detailed(), AUTHOR)

    await repository.deleteCustomer(saved.id)

    assert.equal(await repository.getCustomer(saved.id), null)
  })

  /*
   * The refusal lives here and not only on the screen, because the screen can be out of
   * date by the time the button is pressed — an invoice may have been issued in another
   * tab since it was drawn.
   */
  it('refuses to delete one with an invoice, whatever the screen said', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createCustomer(detailed(), AUTHOR)
    await repository.createDraft(draft({ customerId: saved.id }), EDITOR)

    await assert.rejects(() => repository.deleteCustomer(saved.id), /archivovat/)
    assert.notEqual(await repository.getCustomer(saved.id), null)
  })

  /* A rule is the record of where its invoices came from, even after it has ended. */
  it('refuses to delete one that holds a rule', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createCustomer(detailed(), AUTHOR)
    let created = await repository.createRecurrencePlan(
      saved.id,
      {
        end: { kind: 'when-switched-off' },
        items: [{ description: 'Nájem', position: 1, quantity: 1, unit: 'ks', unitPrice: 100000 }],
        name: 'Nájem sálu',
        orderNumber: '',
        outcome: 'issued',
        period: 'monthly',
        startsOn: REFERENCE,
      },
      AUTHOR,
    )
    await repository.endRecurrence(created.id, AUTHOR)

    await assert.rejects(() => repository.deleteCustomer(saved.id), /archivovat/)
  })

  it('archives rather than deletes, and drops the record from the pickers', async () => {
    let repository = await createTestRepository(createSeedState(REFERENCE))
    let [first] = await repository.listCustomers()

    await repository.setCustomerArchived(first!.id, true, AUTHOR)

    let names = (await repository.listCustomers()).map((customer) => customer.name)
    assert.ok(!names.includes(first!.name))

    // Still there, because its invoices have to stay findable.
    assert.notEqual(await repository.getCustomer(first!.id), null)
  })

  it('sorts the summaries by what is owed, largest first', async () => {
    let repository = await createTestRepository(createSeedState(REFERENCE))
    let summaries = await repository.listCustomerSummaries(2026, REFERENCE)
    let owed = summaries.map((summary) => summary.outstanding)

    assert.deepEqual(
      owed,
      [...owed].sort((left, right) => right - left),
    )
  })
})
