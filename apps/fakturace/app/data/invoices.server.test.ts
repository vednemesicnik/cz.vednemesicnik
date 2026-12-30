import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'
import { describe, it } from 'remix/test'

import { isRepositoryError } from './invoice-repository.ts'
import {
  AUTHOR,
  draft,
  EDITOR,
  emptyRepository,
  issued,
  ISSUED_BY,
  REFERENCE,
} from './test-data.server.ts'
import { namedAuthor } from '../domain/person.ts'

describe('createDraft', () => {
  it('stores a draft with no number at all', async () => {
    let repository = await emptyRepository()
    let invoice = await repository.createDraft(draft(), EDITOR)

    assert.equal(invoice.number, null)
    assert.equal(invoice.status, 'draft')
    assert.deepEqual(invoice.payments, [])
  })

  it('recomputes the total from the items', async () => {
    let repository = await emptyRepository()
    let invoice = await repository.createDraft(draft(), EDITOR)

    assert.equal(invoice.total, 20000)
  })

  it('numbers items from one, in order', async () => {
    let repository = await emptyRepository()
    let invoice = await repository.createDraft(
      draft({
        items: [
          {
            description: 'A',
            position: 9,
            quantity: 1,
            total: 100,
            unit: 'ks',
            unitPrice: 100,
          },
          {
            description: 'B',
            position: 4,
            quantity: 1,
            total: 200,
            unit: 'ks',
            unitPrice: 200,
          },
        ],
      }),
      EDITOR,
    )

    assert.deepEqual(
      invoice.items.map((item) => item.position),
      [1, 2],
    )
  })

  it('opens the history with the draft being created', async () => {
    let repository = await emptyRepository()
    let invoice = await repository.createDraft(draft(), EDITOR)

    assert.deepEqual(
      invoice.history.map((event) => event.kind),
      ['created'],
    )
  })
})

describe('issueInvoice', () => {
  it('allocates the first number of the year', async () => {
    let { invoice } = await issued()

    assert.equal(invoice.number, '20260001')
    assert.equal(invoice.status, 'issued')
    assert.equal(invoice.issuedBy, ISSUED_BY)
  })

  it('records it in the history with nothing but who did it', async () => {
    let { invoice } = await issued()
    let event = invoice.history.at(-1)

    assert.equal(event?.kind, 'issued')
    assert.deepEqual(event?.by, AUTHOR)
    // The number is in the heading, the breadcrumb and the address, and never moves.
    assert.equal(event?.detail, '')
  })

  it('gives every concurrent caller a different number', async () => {
    let repository = await emptyRepository()
    let drafts = await Promise.all(
      Array.from({ length: 25 }, () => repository.createDraft(draft(), EDITOR)),
    )

    let issuedAll = await Promise.all(
      drafts.map((invoice) => repository.issueInvoice(invoice.id, EDITOR)),
    )
    let numbers = issuedAll.map((invoice) => invoice.number)

    assert.equal(new Set(numbers).size, numbers.length, 'numbers must be unique under concurrency')
    assert.equal(numbers.toSorted().at(-1), '20260025')
  })

  it('uses the issue date to decide the year', async () => {
    let { invoice } = await issued(await emptyRepository(), {
      dueDate: Temporal.PlainDate.from('2025-12-15'),
      issueDate: Temporal.PlainDate.from('2025-12-01'),
    })

    assert.equal(invoice.number, '20250001')
  })

  it('refuses to issue the same invoice twice', async () => {
    let { invoice, repository } = await issued()

    await assert.rejects(() => repository.issueInvoice(invoice.id, EDITOR), isRepositoryError)
  })

  it('refuses an invoice with no items', async () => {
    let repository = await emptyRepository()
    let created = await repository.createDraft(draft({ items: [] }), EDITOR)

    await assert.rejects(() => repository.issueInvoice(created.id, EDITOR), isRepositoryError)
  })

  /*
   * `9c`: *„Koncept se uloží i s chybami — vystavení je zamčené, dokud nejsou
   * opravené."* The store is where the lock has to be, because it is the only thing
   * both the form and the scheduler go through to spend a number.
   */
  it('refuses a draft whose row has no description', async () => {
    let repository = await emptyRepository()
    let created = await repository.createDraft(
      draft({
        items: [
          {
            description: '',
            position: 1,
            quantity: 1,
            total: 10000,
            unit: 'ks',
            unitPrice: 10000,
          },
        ],
      }),
      EDITOR,
    )

    await assert.rejects(() => repository.issueInvoice(created.id, EDITOR), isRepositoryError)
  })

  it('refuses a draft with no customer, and spends no number doing it', async () => {
    let repository = await emptyRepository()
    let created = await repository.createDraft(
      draft({
        customer: {
          city: '',
          identificationNumber: '',
          name: '',
          street: '',
          taxNumber: '',
          zip: '',
        },
      }),
      EDITOR,
    )

    await assert.rejects(() => repository.issueInvoice(created.id, EDITOR), isRepositoryError)

    // A number is a ledger entry, not a reservation: one spent on a refusal is a gap
    // in the sequence somebody has to explain to an auditor.
    let next = await repository.createDraft(draft(), EDITOR)
    assert.equal((await repository.issueInvoice(next.id, EDITOR)).number, '20260001')
  })
})

describe('the stored data cannot be mutated through a returned object', () => {
  it('ignores changes made to a returned invoice', async () => {
    let repository = await emptyRepository()
    let created = await repository.createDraft(draft(), EDITOR)

    created.customer.name = 'Podvržený odběratel'
    created.items[0]!.description = 'Podvržená položka'
    created.history.push({
      amount: null,
      at: REFERENCE.toZonedDateTime(TIME_ZONE).toInstant(),
      by: namedAuthor('Nikdo'),
      channel: null,
      detail: '',
      kind: 'cancelled',
      occurredOn: null,
      signer: null,
      versionNumber: null,
    })

    let stored = await repository.getInvoice(created.id)
    assert.equal(stored?.customer.name, 'Testovací odběratel')
    assert.equal(stored?.items[0]?.description, 'Položka')
    assert.equal(stored?.history.length, 1)
  })
})

describe('updateInvoice', () => {
  it('changes a draft without writing history', async () => {
    let repository = await emptyRepository()
    let created = await repository.createDraft(draft(), EDITOR)

    let updated = await repository.updateInvoice(
      created.id,
      draft({ note: 'Nová poznámka' }),
      AUTHOR,
    )

    assert.equal(updated.note, 'Nová poznámka')
    assert.deepEqual(
      updated.history.map((event) => event.kind),
      ['created'],
    )
  })

  it('records what moved on an issued invoice', async () => {
    let { invoice, repository } = await issued()

    let updated = await repository.updateInvoice(
      invoice.id,
      draft({ dueDate: REFERENCE.add({ days: 30 }) }),
      AUTHOR,
    )

    let event = updated.history.at(-1)
    assert.equal(event?.kind, 'edited')
    assert.match(event?.detail ?? '', /splatnost/)
  })

  it('writes no history entry when nothing on the document changed', async () => {
    let { invoice, repository } = await issued()
    let before = invoice.history.length

    let updated = await repository.updateInvoice(invoice.id, draft(), AUTHOR)
    assert.equal(updated.history.length, before)
  })

  /* The number and the issue date are what the sequence rests on. */
  it('refuses to move the issue date of an issued invoice', async () => {
    let { invoice, repository } = await issued()

    let updated = await repository.updateInvoice(
      invoice.id,
      draft({ issueDate: REFERENCE.subtract({ days: 60 }) }),
      AUTHOR,
    )

    assert.equal(updated.issueDate.toString(), REFERENCE.toString())
    assert.equal(updated.number, '20260001')
  })

  it('refuses to edit an invoice the customer already has', async () => {
    let { invoice, repository } = await issued()
    await repository.recordSent(
      invoice.id,
      { isByHand: false, on: REFERENCE, to: '', versionNumber: null, via: 'email' },
      AUTHOR,
    )

    await assert.rejects(
      () => repository.updateInvoice(invoice.id, draft({ note: 'Pozdě' }), AUTHOR),
      isRepositoryError,
    )
  })
})

describe('setInternalNote', () => {
  /* The one field editable in every state — it is never printed. */
  it('changes on a paid invoice', async () => {
    let { invoice, repository } = await issued()
    await repository.recordPayment(
      invoice.id,
      { actKey: null, amount: invoice.total, method: 'bank', on: REFERENCE },
      AUTHOR,
    )

    let noted = await repository.setInternalNote(invoice.id, 'Platba přišla z jiného účtu', AUTHOR)
    assert.equal(noted.internalNote, 'Platba přišla z jiného účtu')
    assert.equal(noted.history.at(-1)?.detail, 'interní poznámka')
  })

  it('writes no history when the note is unchanged', async () => {
    let { invoice, repository } = await issued()
    let before = invoice.history.length

    let noted = await repository.setInternalNote(invoice.id, '', AUTHOR)
    assert.equal(noted.history.length, before)
  })
})

describe('missing invoices', () => {
  it('returns null rather than throwing on a read', async () => {
    let repository = await emptyRepository()
    assert.equal(await repository.getInvoice('nope'), null)
  })

  it('rejects a write with a readable message', async () => {
    let repository = await emptyRepository()
    await assert.rejects(() => repository.removePayments('nope', AUTHOR), /neexistuje/)
  })
})
