import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type * as RemixTest from 'remix/test'

import type { Actor } from '../domain/account.ts'
import type { CustomerDraft } from '../domain/customer.ts'
import { now } from '../domain/dates.ts'
import type { DocumentVersionDraft } from '../domain/document-version.ts'
import type { Invoice, InvoiceDraft } from '../domain/invoice.ts'
import type { RecurrencePlanDraft } from '../domain/recurrence.ts'
import { nextIssueOn } from '../domain/recurrence.ts'
import { amountOutstanding, editMode, invoiceState, isOutstanding } from '../domain/invoice.ts'
import { createNumberLedger } from '../domain/invoice-number.ts'
import { createSeedSettings, createSeedState, type RepositoryState } from './fixtures.server.ts'
import { isRepositoryError, type InvoiceRepository } from './invoice-repository.ts'

const REFERENCE = Temporal.PlainDate.from('2026-07-28')
const ISSUED_BY = 'Testovací editor'
/* The account behind that name, for the methods that stamp an issuing party. It need not
   exist in the store: an account nobody has provisioned simply has no signature. */
const EDITOR: Actor = { displayName: ISSUED_BY, id: 'a1' }

/**
 * Everything an `InvoiceRepository` has to do, tested through the interface alone.
 *
 * Run against every implementation. An adapter that passes this is interchangeable
 * with the one beside it, which is the property the whole storage seam rests on —
 * and the reason the tests were written against the interface rather than against
 * the in-memory store they happened to start in.
 *
 * Nothing in here may reach past `InvoiceRepository`. A test that knows how records
 * are kept stops being a contract and starts being a second implementation.
 *
 * The suite running it hands over its own `describe` and `it`. This file is outside the test
 * globs, so a runner change that rewrites only the matched files would otherwise leave it
 * registering every contract test with a runner nobody runs, while the suites stay green.
 */
export function describeInvoiceRepositoryContract(
  label: string,
  createRepository: (initial: RepositoryState) => InvoiceRepository,
  { describe, it }: Pick<typeof RemixTest, 'describe' | 'it'>,
) {
  describe(label, () => {
    function emptyRepository() {
      return createRepository({
        customers: [],
        invoices: [],
        ledger: createNumberLedger(),
        recurrences: [],
        settings: createSeedSettings(),
      })
    }

    function draft(overrides: Partial<InvoiceDraft> = {}): InvoiceDraft {
      return {
        customer: {
          city: 'Praha 1',
          identificationNumber: '',
          name: 'Testovací odběratel',
          street: '',
          taxNumber: '',
          zip: '',
        },
        customerId: null,
        delivery: 'email' as const,
        deliveryEmail: '',
        dueDate: REFERENCE.add({ days: 14 }),
        issueDate: REFERENCE,
        items: [
          {
            description: 'Položka',
            position: 1,
            quantity: 2,
            total: 20000,
            unit: 'ks',
            unitPrice: 10000,
          },
        ],
        note: '',
        orderNumber: '',
        payment: 'bank' as const,
        rounding: 'none' as const,
        ...overrides,
      }
    }

    /** The common setup: a draft that has been issued and therefore has a number. */
    async function issued(repository = emptyRepository(), overrides: Partial<InvoiceDraft> = {}) {
      let created = await repository.createDraft(draft(overrides), ISSUED_BY)
      return { invoice: await repository.issueInvoice(created.id, EDITOR), repository }
    }

    describe('createDraft', () => {
      it('stores a draft with no number at all', async () => {
        let repository = emptyRepository()
        let invoice = await repository.createDraft(draft(), ISSUED_BY)

        assert.equal(invoice.number, null)
        assert.equal(invoice.status, 'draft')
        assert.deepEqual(invoice.payments, [])
      })

      it('recomputes the total from the items', async () => {
        let repository = emptyRepository()
        let invoice = await repository.createDraft(draft(), ISSUED_BY)

        assert.equal(invoice.total, 20000)
      })

      it('numbers items from one, in order', async () => {
        let repository = emptyRepository()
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
          ISSUED_BY,
        )

        assert.deepEqual(
          invoice.items.map((item) => item.position),
          [1, 2],
        )
      })

      it('opens the history with the draft being created', async () => {
        let repository = emptyRepository()
        let invoice = await repository.createDraft(draft(), ISSUED_BY)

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
        assert.equal(event?.by, ISSUED_BY)
        // The number is in the heading, the breadcrumb and the address, and never moves.
        assert.equal(event?.detail, '')
      })

      it('gives every concurrent caller a different number', async () => {
        let repository = emptyRepository()
        let drafts = await Promise.all(
          Array.from({ length: 25 }, () => repository.createDraft(draft(), ISSUED_BY)),
        )

        let issuedAll = await Promise.all(
          drafts.map((invoice) => repository.issueInvoice(invoice.id, EDITOR)),
        )
        let numbers = issuedAll.map((invoice) => invoice.number)

        assert.equal(
          new Set(numbers).size,
          numbers.length,
          'numbers must be unique under concurrency',
        )
        assert.equal(numbers.toSorted().at(-1), '20260025')
      })

      it('uses the issue date to decide the year', async () => {
        let { invoice } = await issued(emptyRepository(), {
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
        let repository = emptyRepository()
        let created = await repository.createDraft(draft({ items: [] }), ISSUED_BY)

        await assert.rejects(() => repository.issueInvoice(created.id, EDITOR), isRepositoryError)
      })

      /*
       * `9c`: *„Koncept se uloží i s chybami — vystavení je zamčené, dokud nejsou
       * opravené."* The store is where the lock has to be, because it is the only thing
       * both the form and the scheduler go through to spend a number.
       */
      it('refuses a draft whose row has no description', async () => {
        let repository = emptyRepository()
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
          ISSUED_BY,
        )

        await assert.rejects(() => repository.issueInvoice(created.id, EDITOR), isRepositoryError)
      })

      it('refuses a draft with no customer, and spends no number doing it', async () => {
        let repository = emptyRepository()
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
          ISSUED_BY,
        )

        await assert.rejects(() => repository.issueInvoice(created.id, EDITOR), isRepositoryError)

        // A number is a ledger entry, not a reservation: one spent on a refusal is a gap
        // in the sequence somebody has to explain to an auditor.
        let next = await repository.createDraft(draft(), ISSUED_BY)
        assert.equal((await repository.issueInvoice(next.id, EDITOR)).number, '20260001')
      })
    })

    describe('the stored data cannot be mutated through a returned object', () => {
      it('ignores changes made to a returned invoice', async () => {
        let repository = emptyRepository()
        let created = await repository.createDraft(draft(), ISSUED_BY)

        created.customer.name = 'Podvržený odběratel'
        created.items[0]!.description = 'Podvržená položka'
        created.history.push({
          amount: null,
          at: REFERENCE.toPlainDateTime(),
          by: 'Nikdo',
          channel: null,
          detail: '',
          kind: 'cancelled',
          occurredOn: null,
          versionNumber: null,
        })

        let stored = await repository.getInvoice(created.id)
        assert.equal(stored?.customer.name, 'Testovací odběratel')
        assert.equal(stored?.items[0]?.description, 'Položka')
        assert.equal(stored?.history.length, 1)
      })
    })

    /* `5d`: the *Vytištěno* band stands on this date, and the handover that ends it is an ordinary
       send — so the date is stored, survives a reload, and is left alone by what comes after. */
    describe('recordPrinted', () => {
      it('keeps the day an issued invoice was printed, with no history line', async () => {
        let { invoice, repository } = await issued()

        let printed = await repository.recordPrinted(invoice.id, REFERENCE)
        let stored = await repository.getInvoice(invoice.id)

        assert.equal(stored?.printedOn?.toString(), REFERENCE.toString())
        assert.equal(printed.status, 'issued')
        assert.equal(printed.history.length, invoice.history.length)
      })

      it('keeps the first date when it is written again', async () => {
        let { invoice, repository } = await issued()

        await repository.recordPrinted(invoice.id, REFERENCE)
        let again = await repository.recordPrinted(invoice.id, REFERENCE.add({ days: 1 }))

        assert.equal(again.printedOn?.toString(), REFERENCE.toString())
      })

      it('refuses a draft', async () => {
        let repository = emptyRepository()
        let created = await repository.createDraft(draft(), ISSUED_BY)

        await assert.rejects(
          () => repository.recordPrinted(created.id, REFERENCE),
          /Tisk nelze zaznamenat/,
        )
      })

      it('stays on the invoice once it has been handed over', async () => {
        let { invoice, repository } = await issued()

        await repository.recordPrinted(invoice.id, REFERENCE)
        let sent = await repository.recordSent(
          invoice.id,
          { isByHand: true, on: REFERENCE, to: '', versionNumber: null, via: 'in-person' },
          ISSUED_BY,
        )

        assert.equal(sent.printedOn?.toString(), REFERENCE.toString())
        assert.equal((await repository.getInvoice(invoice.id))?.status, 'sent')
      })
    })

    describe('recordSent', () => {
      it('moves an issued invoice to sent and keeps how it went', async () => {
        let { invoice, repository } = await issued()

        let sent = await repository.recordSent(
          invoice.id,
          { isByHand: true, on: REFERENCE, to: '', versionNumber: null, via: 'post' },
          ISSUED_BY,
        )

        assert.equal(sent.status, 'sent')
        assert.equal(sent.sentVia, 'post')
        assert.equal(sent.sentOn?.toString(), REFERENCE.toString())
        assert.equal(sent.history.at(-1)?.kind, 'sent')
      })

      /*
       * `5c` reads the version back out of the history — "Odesláno — verze 1 (PDF)" —
       * so it is stored as a number rather than spelled into the Czech detail line,
       * which would have to be parsed back out of a sentence somebody may reword.
       */
      it('stamps the document version the customer was given', async () => {
        let { invoice, repository } = await issued()

        let sent = await repository.recordSent(
          invoice.id,
          {
            isByHand: false,
            on: REFERENCE,
            to: 'ucetni@external.test',
            versionNumber: 2,
            via: 'email',
          },
          ISSUED_BY,
        )

        assert.equal(sent.history.at(-1)?.versionNumber, 2)
      })

      /* The channel travels as a channel and the address is the detail on its own, so the
         card can read *Odesláno e-mailem — adresa · jméno* — one em dash and one middle dot
         rather than the two dots a channel glued into the detail used to make. */
      it('keeps the channel and the address apart', async () => {
        let { invoice, repository } = await issued()

        let sent = await repository.recordSent(
          invoice.id,
          {
            isByHand: false,
            on: REFERENCE,
            to: 'ucetni@external.test',
            versionNumber: 1,
            via: 'email',
          },
          ISSUED_BY,
        )
        let event = sent.history.at(-1)

        assert.equal(event?.channel, 'email')
        assert.equal(event?.detail, 'ucetni@external.test')
      })

      /* Null is an answer, not a gap: a document handed over by post may predate any
         render, and claiming a version it never had would be worse than admitting none. */
      it('records no version when none was filed', async () => {
        let { invoice, repository } = await issued()

        let sent = await repository.recordSent(
          invoice.id,
          { isByHand: true, on: REFERENCE, to: '', versionNumber: null, via: 'in-person' },
          ISSUED_BY,
        )

        assert.equal(sent.history.at(-1)?.versionNumber, null)
      })

      /*
       * The bounce, and the column behind it. `3b` keeps this off the status: the
       * document is still issued and still owed, and the only thing that changed is
       * that the customer never saw it.
       */
      it('records a delivery failure without moving the invoice', async () => {
        let { invoice, repository } = await issued()
        let at = Temporal.PlainDateTime.from('2026-08-02T09:14')

        let bounced = await repository.recordUndelivered(invoice.id, {
          at,
          reason: 'adresa neexistuje',
        })

        assert.equal(bounced.undelivered?.reason, 'adresa neexistuje')
        assert.equal(bounced.undelivered?.at.toString(), at.toString())
        assert.equal(bounced.status, invoice.status, 'the status is untouched')

        let reread = await repository.getInvoice(invoice.id)
        assert.equal(reread?.undelivered?.reason, 'adresa neexistuje')
      })

      /* Sweeping the same mailbox again returns the same failure — not news. */
      it('absorbs a repeat of the same failure', async () => {
        let { invoice, repository } = await issued()
        let first = Temporal.PlainDateTime.from('2026-08-02T09:14')

        await repository.recordUndelivered(invoice.id, { at: first, reason: 'adresa neexistuje' })
        let again = await repository.recordUndelivered(invoice.id, {
          at: Temporal.PlainDateTime.from('2026-08-02T09:29'),
          reason: 'plná schránka',
        })

        assert.equal(again.undelivered?.at.toString(), first.toString())
      })

      /* A send that works is the answer to a bounce, so the tag comes off with it. */
      it('clears the failure when the invoice goes out again', async () => {
        let { invoice, repository } = await issued()
        await repository.recordUndelivered(invoice.id, {
          at: Temporal.PlainDateTime.from('2026-08-02T09:14'),
          reason: 'adresa neexistuje',
        })

        let resent = await repository.recordSent(
          invoice.id,
          {
            isByHand: false,
            on: REFERENCE,
            to: 'spravne@external.test',
            versionNumber: 1,
            via: 'email',
          },
          ISSUED_BY,
        )

        assert.equal(resent.undelivered, null)
      })

      it('refuses to send a draft', async () => {
        let repository = emptyRepository()
        let created = await repository.createDraft(draft(), ISSUED_BY)

        await assert.rejects(
          () =>
            repository.recordSent(
              created.id,
              { isByHand: false, on: REFERENCE, to: '', versionNumber: null, via: 'email' },
              ISSUED_BY,
            ),
          isRepositoryError,
        )
      })

      /* Recording a send after payment is bookkeeping, not a step backwards. */
      it('leaves a paid invoice paid', async () => {
        let { invoice, repository } = await issued()
        await repository.recordPayment(
          invoice.id,
          { actKey: null, amount: invoice.total, method: 'bank', on: REFERENCE },
          ISSUED_BY,
        )

        let sent = await repository.recordSent(
          invoice.id,
          { isByHand: true, on: REFERENCE, to: '', versionNumber: null, via: 'in-person' },
          ISSUED_BY,
        )

        // The status never said "paid" and still does not — the money is what says so.
        assert.equal(sent.status, 'sent')
        assert.equal(invoiceState(sent, REFERENCE), 'paid')
      })
    })

    describe('updateInvoice', () => {
      it('changes a draft without writing history', async () => {
        let repository = emptyRepository()
        let created = await repository.createDraft(draft(), ISSUED_BY)

        let updated = await repository.updateInvoice(
          created.id,
          draft({ note: 'Nová poznámka' }),
          ISSUED_BY,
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
          ISSUED_BY,
        )

        let event = updated.history.at(-1)
        assert.equal(event?.kind, 'edited')
        assert.match(event?.detail ?? '', /splatnost/)
      })

      it('writes no history entry when nothing on the document changed', async () => {
        let { invoice, repository } = await issued()
        let before = invoice.history.length

        let updated = await repository.updateInvoice(invoice.id, draft(), ISSUED_BY)
        assert.equal(updated.history.length, before)
      })

      /* The number and the issue date are what the sequence rests on. */
      it('refuses to move the issue date of an issued invoice', async () => {
        let { invoice, repository } = await issued()

        let updated = await repository.updateInvoice(
          invoice.id,
          draft({ issueDate: REFERENCE.subtract({ days: 60 }) }),
          ISSUED_BY,
        )

        assert.equal(updated.issueDate.toString(), REFERENCE.toString())
        assert.equal(updated.number, '20260001')
      })

      it('refuses to edit an invoice the customer already has', async () => {
        let { invoice, repository } = await issued()
        await repository.recordSent(
          invoice.id,
          { isByHand: false, on: REFERENCE, to: '', versionNumber: null, via: 'email' },
          ISSUED_BY,
        )

        await assert.rejects(
          () => repository.updateInvoice(invoice.id, draft({ note: 'Pozdě' }), ISSUED_BY),
          isRepositoryError,
        )
      })
    })

    describe('cancelInvoice', () => {
      it('marks it cancelled without removing it', async () => {
        let { invoice, repository } = await issued()

        let cancelled = await repository.cancelInvoice(invoice.id, ISSUED_BY)
        assert.equal(cancelled.status, 'cancelled')

        let stored = await repository.getInvoice(invoice.id)
        assert.equal(stored?.status, 'cancelled')
      })

      /* A cancelled invoice keeps its number — that is the whole point of cancelling
       rather than deleting. */
      it('does not release the number', async () => {
        let { invoice, repository } = await issued()
        await repository.cancelInvoice(invoice.id, ISSUED_BY)

        let second = await issued(repository)
        assert.equal(second.invoice.number, '20260002')
      })

      /* Reversing the payment is its own decision, and has to come first. */
      it('refuses to cancel a paid invoice until it is returned to unpaid', async () => {
        let { invoice, repository } = await issued()
        await repository.recordPayment(
          invoice.id,
          { actKey: null, amount: invoice.total, method: 'bank', on: REFERENCE },
          ISSUED_BY,
        )

        await assert.rejects(
          () => repository.cancelInvoice(invoice.id, ISSUED_BY),
          isRepositoryError,
        )

        await repository.removePayments(invoice.id, ISSUED_BY)
        let cancelled = await repository.cancelInvoice(invoice.id, ISSUED_BY)
        assert.equal(cancelled.status, 'cancelled')
      })

      /*
       * A draft has no number, went nowhere and is deleted rather than voided — so the two
       * marks the sheet can carry exclude each other, and no rule is needed for which of
       * them wins a page (`27 Doklad` 11, `02 Zkouška tvar a doklad - doklad` 05).
       */
      it('refuses to cancel a draft, which is deleted instead', async () => {
        let repository = emptyRepository()
        let invoice = await repository.createDraft(draft(), ISSUED_BY)

        await assert.rejects(
          () => repository.cancelInvoice(invoice.id, ISSUED_BY),
          isRepositoryError,
        )
      })

      it('refuses to cancel twice', async () => {
        let { invoice, repository } = await issued()
        await repository.cancelInvoice(invoice.id, ISSUED_BY)

        await assert.rejects(
          () => repository.cancelInvoice(invoice.id, ISSUED_BY),
          isRepositoryError,
        )
      })

      it('refuses to edit a cancelled invoice', async () => {
        let { invoice, repository } = await issued()
        await repository.cancelInvoice(invoice.id, ISSUED_BY)

        await assert.rejects(
          () => repository.updateInvoice(invoice.id, draft(), ISSUED_BY),
          isRepositoryError,
        )
      })

      it('points a duplicate of a cancelled invoice back at what it replaces', async () => {
        let { invoice, repository } = await issued()
        await repository.cancelInvoice(invoice.id, ISSUED_BY)

        let copy = await repository.duplicateInvoice(invoice.id, ISSUED_BY)
        assert.equal(copy.replacesNumber, '20260001')
        assert.equal(copy.status, 'draft')
        assert.equal(copy.number, null)
      })

      /* The one named exception to "no document number in a history line": the history above
         does not come with the copy and nothing on the screen draws where it came from, so
         this line is the only lasting trace of the origin. */
      it('keeps the number it was copied from, as the only trace of where it came from', async () => {
        let { invoice, repository } = await issued()

        let copy = await repository.duplicateInvoice(invoice.id, ISSUED_BY)
        let event = copy.history.at(-1)

        assert.deepEqual(
          copy.history.map((entry) => entry.kind),
          ['created'],
          'the original trail stayed with the original',
        )
        assert.equal(event?.detail, 'z faktury 20260001')
      })
    })

    describe('deleteDraft', () => {
      it('removes a draft outright', async () => {
        let repository = emptyRepository()
        let created = await repository.createDraft(draft(), ISSUED_BY)

        await repository.deleteDraft(created.id)
        assert.equal(await repository.getInvoice(created.id), null)
      })

      it('refuses to delete an issued invoice', async () => {
        let { invoice, repository } = await issued()

        await assert.rejects(() => repository.deleteDraft(invoice.id), isRepositoryError)
      })
    })

    describe('payments', () => {
      /**
       * The whole invoice, arriving on one day by bank transfer.
       *
       * `actKey` is the caller's so that a repeat can be handed over deliberately; null is the
       * ordinary case and means no question stood behind the call.
       */
      function inFull(invoice: { total: number }, on = REFERENCE, actKey: string | null = null) {
        return { actKey, amount: invoice.total, method: 'bank' as const, note: '', on }
      }

      it('records what arrived, and settles the invoice when it covers the total', async () => {
        let { invoice, repository } = await issued()
        let on = REFERENCE.add({ days: 3 })

        let paid = await repository.recordPayment(invoice.id, inFull(invoice, on), ISSUED_BY)

        assert.equal(paid.payments.length, 1)
        assert.equal(paid.payments[0]?.amount, invoice.total)
        assert.equal(paid.payments[0]?.on.toString(), on.toString())
        assert.ok(paid.payments[0]?.confirmed, 'a payment somebody typed is confirmed by typing it')
        assert.equal(invoiceState(paid, REFERENCE), 'paid')
      })

      /* The reason payments are records and not a flag: a part payment is neither
       paid nor unpaid, and both answers would be wrong. */
      it('leaves an invoice partly paid when less than the total arrives', async () => {
        let { invoice, repository } = await issued()

        let partly = await repository.recordPayment(
          invoice.id,
          { actKey: null, amount: invoice.total - 1000, method: 'bank', on: REFERENCE },
          ISSUED_BY,
        )

        assert.equal(invoiceState(partly, REFERENCE), 'partial')
        assert.equal(amountOutstanding(partly), 1000)
        assert.ok(isOutstanding(partly), 'the rest is still owed')
      })

      it('adds up across several payments', async () => {
        let { invoice, repository } = await issued()
        let half = Math.floor(invoice.total / 2)

        await repository.recordPayment(
          invoice.id,
          { actKey: null, amount: half, method: 'bank', on: REFERENCE },
          ISSUED_BY,
        )
        let settled = await repository.recordPayment(
          invoice.id,
          {
            actKey: null,
            amount: invoice.total - half,
            method: 'cash',
            on: REFERENCE.add({ days: 5 }),
          },
          ISSUED_BY,
        )

        assert.equal(settled.payments.length, 2)
        assert.equal(invoiceState(settled, REFERENCE), 'paid')
        assert.equal(amountOutstanding(settled), 0)
      })

      it('shows more than was asked for as overpaid', async () => {
        let { invoice, repository } = await issued()

        let over = await repository.recordPayment(
          invoice.id,
          { actKey: null, amount: invoice.total + 60000, method: 'bank', on: REFERENCE },
          ISSUED_BY,
        )

        assert.equal(invoiceState(over, REFERENCE), 'overpaid')
        assert.equal(amountOutstanding(over), 0)
      })

      /* A settled invoice is not late, however old the date on it is. */
      it('stops an overdue invoice being overdue once it is settled', async () => {
        let { invoice, repository } = await issued()
        let afterDue = invoice.dueDate.add({ days: 20 })

        assert.equal(invoiceState(invoice, afterDue), 'overdue')

        let paid = await repository.recordPayment(invoice.id, inFull(invoice), ISSUED_BY)
        assert.equal(invoiceState(paid, afterDue), 'paid')
      })

      /*
       * A press whose answer never reached the browser looks exactly like one that never
       * left, so the confirm can be pressed twice. The key the question was drawn with is what
       * tells the two apart — and it has to be the key, because the figures cannot: the pair
       * below pays the same amount on the same day twice and both are meant.
       */
      describe('a second press of the same confirmation', () => {
        it('writes the payment once, and answers with the invoice as it already stood', async () => {
          let { invoice, repository } = await issued()

          let first = await repository.recordPayment(
            invoice.id,
            inFull(invoice, REFERENCE, 'press-1'),
            ISSUED_BY,
          )
          let again = await repository.recordPayment(
            invoice.id,
            inFull(invoice, REFERENCE, 'press-1'),
            ISSUED_BY,
          )

          assert.equal(again.payments.length, 1, 'the money was written twice')
          assert.deepEqual(again.payments[0]?.id, first.payments[0]?.id)
          assert.equal(
            again.history.filter((event) => event.kind === 'paid').length,
            1,
            'the trail gained a line for a payment that never arrived',
          )
        })

        it('is still two payments when the two presses are two questions', async () => {
          let { invoice, repository } = await issued()
          let half = Math.floor(invoice.total / 2)
          let sameAgain = { amount: half, method: 'bank' as const, on: REFERENCE }

          await repository.recordPayment(invoice.id, { ...sameAgain, actKey: 'press-1' }, ISSUED_BY)
          let twice = await repository.recordPayment(
            invoice.id,
            { ...sameAgain, actKey: 'press-2' },
            ISSUED_BY,
          )

          assert.equal(twice.payments.length, 2, 'two genuine payments were taken for one')
        })

        /* The bulk act and the scheduler send none, and two of those are two acts — otherwise
           a second instalment of the same size would silently vanish. */
        it('writes both when neither press carries a key', async () => {
          let { invoice, repository } = await issued()
          let half = Math.floor(invoice.total / 2)
          let instalment = {
            actKey: null,
            amount: half,
            method: 'bank' as const,
            on: REFERENCE,
          }

          await repository.recordPayment(invoice.id, instalment, ISSUED_BY)
          let twice = await repository.recordPayment(invoice.id, instalment, ISSUED_BY)

          assert.equal(twice.payments.length, 2)
        })

        /* The check runs before the state is looked at, so the answer is the one the first
           press got rather than a refusal about a state that press never met. */
        it('is answered even once the invoice has been cancelled since', async () => {
          let { invoice, repository } = await issued()
          let part = {
            actKey: 'press-1',
            amount: 1000,
            method: 'bank' as const,
            on: REFERENCE,
          }

          await repository.recordPayment(invoice.id, part, ISSUED_BY)
          await repository.cancelInvoice(invoice.id, ISSUED_BY)

          let again = await repository.recordPayment(invoice.id, part, ISSUED_BY)

          assert.equal(again.payments.length, 1)
          assert.equal(again.status, 'cancelled')
        })
      })

      it('drops every payment when the invoice goes back among the unpaid', async () => {
        let { invoice, repository } = await issued()
        await repository.recordPayment(invoice.id, inFull(invoice), ISSUED_BY)

        let back = await repository.removePayments(invoice.id, ISSUED_BY)

        assert.deepEqual(back.payments, [])
        assert.equal(invoiceState(back, REFERENCE), 'issued')
        assert.equal(
          back.status,
          'issued',
          'the document never moved, so there is nothing to restore',
        )
      })

      it('records the amount as a figure and the method as prose', async () => {
        let { invoice, repository } = await issued()
        let paid = await repository.recordPayment(
          invoice.id,
          { actKey: null, amount: 150000, method: 'cash', on: REFERENCE },
          ISSUED_BY,
        )

        let event = paid.history.at(-1)
        assert.equal(event?.kind, 'paid')
        /* The figure travels as a figure, because the card's sentence names the payment —
           *Platba 1 500 Kč — hotově* — and a sentence built from a table cannot read a number
           back out of prose. The word is the one prose uses, not the form's *Hotově*. */
        assert.equal(event?.amount, 150000)
        assert.equal(event?.detail, 'hotově')
      })

      it('keeps the method exactly as given', async () => {
        let { invoice, repository } = await issued()

        let paid = await repository.recordPayment(
          invoice.id,
          {
            actKey: null,
            amount: 500,
            method: 'offset',
            on: REFERENCE,
          },
          ISSUED_BY,
        )

        assert.equal(paid.payments[0]?.method, 'offset')
      })

      it('refuses a payment against a cancelled invoice', async () => {
        let { invoice, repository } = await issued()
        await repository.cancelInvoice(invoice.id, ISSUED_BY)

        await assert.rejects(
          () => repository.recordPayment(invoice.id, inFull(invoice), ISSUED_BY),
          isRepositoryError,
        )
      })

      it('refuses a payment against a draft, and a zero one against anything', async () => {
        let repository = emptyRepository()
        let openDraft = await repository.createDraft(draft(), ISSUED_BY)

        await assert.rejects(
          () => repository.recordPayment(openDraft.id, inFull(openDraft), ISSUED_BY),
          isRepositoryError,
        )

        let { invoice } = await issued(repository)
        await assert.rejects(
          () =>
            repository.recordPayment(
              invoice.id,
              { actKey: null, amount: 0, method: 'bank', on: REFERENCE },
              ISSUED_BY,
            ),
          isRepositoryError,
        )
      })

      describe('one payment at a time', () => {
        let later = REFERENCE.add({ days: 5 })

        /** An invoice settled in two instalments, a transfer and then cash five days later. */
        async function inTwo() {
          let { invoice, repository } = await issued()
          let half = Math.floor(invoice.total / 2)
          await repository.recordPayment(
            invoice.id,
            { actKey: null, amount: half, method: 'bank', on: REFERENCE },
            ISSUED_BY,
          )
          let settled = await repository.recordPayment(
            invoice.id,
            { actKey: null, amount: invoice.total - half, method: 'cash', on: later },
            ISSUED_BY,
          )
          let [first, second] = settled.payments
          assert.ok(first !== undefined && second !== undefined)

          return { first, invoice: settled, repository, second }
        }

        it('rewrites the second instalment and leaves the first as it was', async () => {
          let { first, invoice, repository, second } = await inTwo()
          let moved = REFERENCE.subtract({ days: 30 })

          let edited = await repository.updatePayment(
            invoice.id,
            second.id,
            { actKey: null, amount: second.amount, method: second.method, on: moved },
            ISSUED_BY,
          )

          assert.deepEqual(edited.payments[0], first)
          assert.equal(edited.payments[1]?.id, second.id, 'the payment keeps its id and its place')
          assert.equal(edited.payments[1]?.on.toString(), moved.toString())
          assert.equal(edited.payments.length, 2)
        })

        it('reads the state off the new sum, in both directions', async () => {
          let { invoice, repository, second } = await inTwo()

          let lowered = await repository.updatePayment(
            invoice.id,
            second.id,
            { actKey: null, amount: second.amount - 1000, method: second.method, on: second.on },
            ISSUED_BY,
          )
          assert.equal(invoiceState(lowered, REFERENCE), 'partial')

          let raised = await repository.updatePayment(
            invoice.id,
            second.id,
            { actKey: null, amount: second.amount + 1000, method: second.method, on: second.on },
            ISSUED_BY,
          )
          assert.equal(invoiceState(raised, REFERENCE), 'overpaid')
        })

        it('writes one line naming what moved, and the amount only once', async () => {
          let { invoice, repository, second } = await inTwo()

          let dated = await repository.updatePayment(
            invoice.id,
            second.id,
            { actKey: null, amount: second.amount, method: second.method, on: REFERENCE },
            ISSUED_BY,
          )
          let named = dated.history.at(-1)
          assert.equal(named?.kind, 'payment-edited')
          assert.equal(named?.amount, second.amount, 'an unchanged amount names the payment')
          assert.match(named?.detail ?? '', /^datum /)

          let priced = await repository.updatePayment(
            invoice.id,
            second.id,
            { actKey: null, amount: second.amount + 500, method: 'bank', on: REFERENCE },
            ISSUED_BY,
          )
          let pair = priced.history.at(-1)
          assert.equal(pair?.amount, null, 'the pair names the payment when the amount moved')
          assert.match(pair?.detail ?? '', /^částka .+ → .+, způsob hotově → převodem$/)
        })

        it('records nothing for a press that changes nothing', async () => {
          let { invoice, repository, second } = await inTwo()

          let same = await repository.updatePayment(
            invoice.id,
            second.id,
            { actKey: 'press-1', amount: second.amount, method: second.method, on: second.on },
            ISSUED_BY,
          )

          assert.equal(same.history.length, invoice.history.length)
        })

        it('answers a repeated press of one edit without a second line', async () => {
          let { invoice, repository, second } = await inTwo()
          let edit = {
            actKey: 'press-1',
            amount: second.amount,
            method: 'card' as const,
            on: later,
          }

          await repository.updatePayment(invoice.id, second.id, edit, ISSUED_BY)
          let again = await repository.updatePayment(invoice.id, second.id, edit, ISSUED_BY)

          assert.equal(again.history.filter((event) => event.kind === 'payment-edited').length, 1)
        })

        it('follows the edited date into the month the payment is counted in', async () => {
          let { invoice, repository } = await issued()
          let paid = await repository.recordPayment(
            invoice.id,
            { ...inFull(invoice), on: Temporal.PlainDate.from('2026-07-20') },
            ISSUED_BY,
          )
          let [payment] = paid.payments
          assert.ok(payment !== undefined)

          await repository.updatePayment(
            invoice.id,
            payment.id,
            { ...payment, on: Temporal.PlainDate.from('2026-06-18') },
            ISSUED_BY,
          )

          let inMonth = async (from: string, to: string) =>
            (
              await repository.listInvoicesPaidBetween(
                Temporal.PlainDate.from(from),
                Temporal.PlainDate.from(to),
              )
            ).some((found) => found.id === invoice.id)
          assert.ok(await inMonth('2026-06-01', '2026-06-30'))
          assert.ok(
            !(await inMonth('2026-07-01', '2026-07-31')),
            'the day of the edit counts for nothing',
          )
        })

        it('refuses an amount that is not money, and a payment that is not there', async () => {
          let { invoice, repository, second } = await inTwo()

          await assert.rejects(
            () =>
              repository.updatePayment(
                invoice.id,
                second.id,
                { actKey: null, amount: 0, method: 'bank', on: REFERENCE },
                ISSUED_BY,
              ),
            (error: unknown) => isRepositoryError(error) && error.field === 'amount',
          )
          await assert.rejects(
            () =>
              repository.updatePayment(
                invoice.id,
                'nope',
                { actKey: null, amount: 100, method: 'bank', on: REFERENCE },
                ISSUED_BY,
              ),
            isRepositoryError,
          )
        })

        it('refuses to touch a payment on a cancelled invoice', async () => {
          let { invoice, repository } = await issued()
          let partly = await repository.recordPayment(
            invoice.id,
            { actKey: null, amount: 1000, method: 'bank', on: REFERENCE },
            ISSUED_BY,
          )
          let [payment] = partly.payments
          assert.ok(payment !== undefined)
          await repository.cancelInvoice(invoice.id, ISSUED_BY)

          await assert.rejects(
            () =>
              repository.updatePayment(
                invoice.id,
                payment.id,
                { ...payment, amount: 2000 },
                ISSUED_BY,
              ),
            isRepositoryError,
          )
          await assert.rejects(
            () => repository.removePayment(invoice.id, payment.id, ISSUED_BY),
            isRepositoryError,
          )
        })

        it('takes one instalment back and leaves the other', async () => {
          let { first, invoice, repository, second } = await inTwo()

          let removed = await repository.removePayment(invoice.id, second.id, ISSUED_BY)

          assert.deepEqual(removed.payments, [first])
          assert.equal(invoiceState(removed, REFERENCE), 'partial')

          let line = removed.history.at(-1)
          assert.equal(line?.kind, 'payment-removed')
          assert.equal(line?.amount, second.amount)
          assert.equal(line?.detail, 'hotově')
        })

        it('leaves the invoice unpaid once the only payment is taken back', async () => {
          let { invoice, repository } = await issued()
          let paid = await repository.recordPayment(invoice.id, inFull(invoice), ISSUED_BY)
          let [payment] = paid.payments
          assert.ok(payment !== undefined)

          let removed = await repository.removePayment(invoice.id, payment.id, ISSUED_BY)

          assert.deepEqual(removed.payments, [])
          assert.equal(invoiceState(removed, REFERENCE), 'issued')
        })

        it('answers a second removal of the same payment as done', async () => {
          let { invoice, repository, second } = await inTwo()

          await repository.removePayment(invoice.id, second.id, ISSUED_BY)
          let again = await repository.removePayment(invoice.id, second.id, ISSUED_BY)

          assert.equal(again.history.filter((event) => event.kind === 'payment-removed').length, 1)
        })
      })
    })

    describe('document versions', () => {
      /**
       * One rendered PDF, as the caller hands it over after the render came back.
       *
       * `id` is the caller's, minted before the render and used as its idempotency key,
       * so the tests below can hand the same one over twice on purpose.
       */
      function rendered(
        invoice: Invoice,
        overrides: Partial<DocumentVersionDraft> = {},
      ): DocumentVersionDraft {
        return {
          createdBy: ISSUED_BY,
          fileId: 'drive-file-1',
          fileName: 'faktura-20260001.pdf',
          fileUrl: 'https://drive.example/drive-file-1',
          id: 'dv1',
          sha256: 'a'.repeat(64),
          sizeBytes: 84_000,
          snapshot: invoice,
          ...overrides,
        }
      }

      it('numbers the first PDF filed against a document as version 1', async () => {
        let { invoice, repository } = await issued()

        let stored = await repository.recordDocumentVersion(
          invoice.id,
          rendered(invoice),
          ISSUED_BY,
        )

        assert.equal(stored.versions.length, 1)
        assert.equal(stored.versions[0]?.versionNumber, 1)
        assert.equal(stored.versions[0]?.invoiceId, invoice.id)
        assert.equal(stored.versions[0]?.sha256, 'a'.repeat(64))
      })

      it('keeps them through a write-off and its reversal', async () => {
        let { invoice, repository } = await issued()
        await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)
        await repository.writeOff(
          invoice.id,
          { actKey: null, on: REFERENCE, reason: 'Odběratel v likvidaci' },
          ISSUED_BY,
        )

        let back = await repository.reverseWriteOff(invoice.id, ISSUED_BY)

        assert.equal(back.versions.length, 1)
        assert.equal((await repository.getInvoice(invoice.id))?.versions.length, 1)
      })

      /* The file has its own version and its own hash, so it has its own creation — without
         it the history can say *verze 2* having never said version 1 existed. */
      it('writes the file into the history, under the act that caused it', async () => {
        let { invoice, repository } = await issued()

        let stored = await repository.recordDocumentVersion(
          invoice.id,
          rendered(invoice),
          ISSUED_BY,
        )
        let event = stored.history.at(-1)

        assert.deepEqual(
          stored.history.map((entry) => entry.kind),
          ['created', 'issued', 'documentVersioned'],
          'the consequence is written after the act, which the card — newest first — draws above it',
        )
        assert.equal(event?.versionNumber, 1)
        assert.equal(event?.detail, '')
        /* Recorded even though the card does not draw it: what changes is the rendering,
           not what the trail keeps. */
        assert.equal(event?.by, ISSUED_BY)
      })

      /* The reason this is a list and not a field: 5c promises the customer's older
       version stays downloadable after a correction is saved. */
      it('files a second render beside the first rather than over it', async () => {
        let { invoice, repository } = await issued()
        await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)

        let stored = await repository.recordDocumentVersion(
          invoice.id,
          rendered(invoice, { fileId: 'drive-file-2', id: 'dv2', sha256: 'b'.repeat(64) }),
          ISSUED_BY,
        )

        assert.deepEqual(
          stored.versions.map((documentVersion) => documentVersion.versionNumber),
          [1, 2],
        )
        assert.equal(stored.versions[0]?.fileId, 'drive-file-1', 'version 1 is still there')
        assert.equal(stored.versions[1]?.fileId, 'drive-file-2')
      })

      /*
       * The retry case, and the reason the id belongs to the caller. A render that
       * succeeded but whose response was lost is repeated with the same key, so the far
       * end returns the same file — storing it again would invent a version nobody was
       * ever sent, and 5c shows version numbers to the customer.
       */
      it('recognises a repeat of the same render and files nothing further', async () => {
        let { invoice, repository } = await issued()
        let render = rendered(invoice)
        await repository.recordDocumentVersion(invoice.id, render, ISSUED_BY)

        let stored = await repository.recordDocumentVersion(invoice.id, render, ISSUED_BY)

        assert.equal(stored.versions.length, 1)
        assert.equal(stored.versions[0]?.versionNumber, 1)
      })

      /*
       * The repair for a filed document that stopped matching what was issued (`8b`).
       *
       * A **new** version, and the wrong one left standing — which is the whole reason this
       * is in the contract rather than in one store's own tests. The first answer kept the
       * number and replaced the file under it; that row would have been dropped by SQLite's
       * `INSERT OR IGNORE` on `UNIQUE (invoice_id, version)` and replaced in memory, so the
       * two stores would have disagreed about what a filed document is.
       */
      it('files a repair as a new version and leaves the old hash where it is', async () => {
        let { invoice, repository } = await issued()
        await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)

        let stored = await repository.refileDocument(
          invoice.id,
          rendered(invoice, { fileId: 'drive-file-2', id: 'dv2', sha256: 'b'.repeat(64) }),
          ISSUED_BY,
        )

        assert.deepEqual(
          stored.versions.map((documentVersion) => documentVersion.versionNumber),
          [1, 2],
        )
        assert.equal(
          stored.versions[0]?.sha256,
          'a'.repeat(64),
          'the hash that proves the file was tampered with was overwritten',
        )
        assert.equal(stored.versions[1]?.sha256, 'b'.repeat(64))
      })

      /* A version gained for no visible reason is a document nobody can account for. */
      it('says in the history that the document was made again', async () => {
        let { invoice, repository } = await issued()
        await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)

        let stored = await repository.refileDocument(
          invoice.id,
          rendered(invoice, { fileId: 'drive-file-2', id: 'dv2' }),
          ISSUED_BY,
        )

        let entry = stored.history.at(-1)
        assert.equal(entry?.kind, 'refiled')
        assert.equal(entry?.by, ISSUED_BY)
        assert.equal(
          entry?.versionNumber,
          2,
          'the entry names a version other than the one it made',
        )
        /* One line per version. This act names its own version, so it keeps that line
           instead of gaining a *Vytvořeno PDF* above it. */
        assert.equal(
          stored.history.filter((event) => event.versionNumber === 2).length,
          1,
          'two entries speak about the same version',
        )
      })

      /* Same retry case as above, and the history must not gain a second entry either. */
      it('recognises a repeat of the same repair and files nothing further', async () => {
        let { invoice, repository } = await issued()
        await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)
        let repair = rendered(invoice, { fileId: 'drive-file-2', id: 'dv2' })
        let once = await repository.refileDocument(invoice.id, repair, ISSUED_BY)

        let twice = await repository.refileDocument(invoice.id, repair, ISSUED_BY)

        assert.equal(twice.versions.length, 2)
        assert.equal(
          twice.history.filter((event) => event.kind === 'refiled').length,
          once.history.filter((event) => event.kind === 'refiled').length,
          'a retried repair wrote a second history entry',
        )
      })

      /* 7a puts the render inside issuing. A draft has no number, so the file could not
       be named and would describe amounts still free to change. */
      it('refuses a draft, which has no number to file a PDF under', async () => {
        let repository = emptyRepository()
        let created = await repository.createDraft(draft(), ISSUED_BY)

        await assert.rejects(
          () => repository.recordDocumentVersion(created.id, rendered(created), ISSUED_BY),
          isRepositoryError,
        )
      })

      it('reads the snapshot back as it was rendered', async () => {
        let { invoice, repository } = await issued()
        await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)

        let stored = await repository.getInvoice(invoice.id)

        assert.equal(stored?.versions[0]?.snapshot.number, invoice.number)
        assert.equal(stored?.versions[0]?.snapshot.total, invoice.total)
        assert.equal(stored?.versions[0]?.snapshot.customer.name, invoice.customer.name)
        // `instanceof`, not a string comparison: a store that serialises the snapshot
        // through JSON hands back "2026-07-28" where the type promises a PlainDate, and
        // comparing `toString()` would happily agree with itself while the caller's next
        // `.add({ days: 1 })` throws.
        assert.ok(
          stored?.versions[0]?.snapshot.issueDate instanceof Temporal.PlainDate,
          'the snapshot must come back with its dates, not strings that look like dates',
        )
      })

      it('reads back what the filed document is, not only where it is', async () => {
        let { invoice, repository } = await issued()
        await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)

        let stored = await repository.getInvoice(invoice.id)

        assert.equal(stored?.versions[0]?.fileName, 'faktura-20260001.pdf')
        assert.equal(stored?.versions[0]?.sizeBytes, 84_000)
      })

      /*
       * A render can answer without either — an older deployment, or a repeat replayed
       * from the script's cache — and the difference between "nobody wrote it down" and
       * "a file called nothing, nought bytes long" is the whole point of storing them.
       */
      it('keeps an unreported name and size absent rather than empty', async () => {
        let { invoice, repository } = await issued()
        await repository.recordDocumentVersion(
          invoice.id,
          rendered(invoice, { fileName: null, sizeBytes: null }),
          ISSUED_BY,
        )

        let stored = await repository.getInvoice(invoice.id)

        assert.equal(stored?.versions[0]?.fileName, null)
        assert.equal(stored?.versions[0]?.sizeBytes, null)
      })

      /*
       * The snapshot is the one thing on a version that must never change again, so it
       * gets the same treatment the rest of the store gets — and it is the easiest to get
       * wrong, being a whole object rather than a scalar.
       */
      it('ignores changes made to a returned snapshot', async () => {
        let { invoice, repository } = await issued()
        let stored = await repository.recordDocumentVersion(
          invoice.id,
          rendered(invoice),
          ISSUED_BY,
        )
        // Read before the mutation below: `invoice` is what was handed in as the
        // snapshot, so an implementation that leaks a reference would rewrite the
        // expected value too and the assertion would pass by accident.
        let total = invoice.total

        stored.versions[0]!.snapshot.customer.name = 'Podvržený odběratel'
        stored.versions[0]!.snapshot.total = 1

        let reread = await repository.getInvoice(invoice.id)
        assert.equal(reread?.versions[0]?.snapshot.customer.name, 'Testovací odběratel')
        assert.equal(reread?.versions[0]?.snapshot.total, total)
      })
    })

    describe('issueCorrection', () => {
      let correction = {
        actKey: null,
        change: -5000,
        dueDate: null,
        issueDate: REFERENCE,
        reason: 'Chybí číslo projektu',
      }

      it('writes a document of its own with a number from the ODD run', async () => {
        let { invoice, repository } = await issued()

        let document = await repository.issueCorrection(invoice.id, correction, EDITOR)

        assert.equal(document.series, 'correction')
        assert.equal(document.number, 'ODD20260001')
        assert.equal(
          document.status,
          'issued',
          'there is no draft stage — the original is already out',
        )
        assert.deepEqual(document.corrects, { id: invoice.id, number: '20260001' })
        assert.equal(invoiceState(document, REFERENCE), 'correction')
      })

      /* The two runs are independent, which is the whole reason the ledger is keyed
       by series: correcting an invoice must not spend an invoice number. */
      it('does not disturb the invoice run', async () => {
        let { invoice, repository } = await issued()
        await repository.issueCorrection(invoice.id, correction, EDITOR)

        let next = await issued(repository)
        assert.equal(next.invoice.number, '20260002')
      })

      /* The change is stored with its sign, on the document and on its line alike: a decrease
         is below zero, so every surface prints what it reads rather than turning it round. */
      it('carries the reason as its single line, and the change with its sign as its total', async () => {
        let { invoice, repository } = await issued()

        let document = await repository.issueCorrection(invoice.id, correction, EDITOR)
        let stored = await repository.getInvoice(document.id)

        assert.equal(document.items.length, 1)
        assert.equal(document.items[0]?.description, 'Chybí číslo projektu')
        assert.equal(stored?.total, -5000)
        assert.equal(stored?.items[0]?.unitPrice, -5000)
        assert.equal(stored?.items[0]?.total, -5000)
      })

      it('stores an increase above zero', async () => {
        let { invoice, repository } = await issued()

        let document = await repository.issueCorrection(
          invoice.id,
          { ...correction, change: 5000, dueDate: REFERENCE },
          EDITOR,
        )
        let stored = await repository.getInvoice(document.id)

        assert.equal(stored?.total, 5000)
        assert.equal(stored?.items[0]?.total, 5000)
      })

      /* `7o`: an increase is a receivable billed weeks later by e-mail, so it is always paid by
         transfer and falls due on the day the form gave rather than on the invoice's term. */
      it('lists the corrective documents of the given invoices, and only those', async () => {
        let repository = emptyRepository()
        let { invoice } = await issued(repository)
        let { invoice: other } = await issued(repository)
        let decrease = await repository.issueCorrection(invoice.id, correction, EDITOR)
        let increase = await repository.issueCorrection(
          invoice.id,
          { ...correction, change: 3500_00, dueDate: REFERENCE.add({ days: 14 }) },
          EDITOR,
        )
        await repository.cancelInvoice(decrease.id, ISSUED_BY)
        let elsewhere = await repository.issueCorrection(other.id, correction, EDITOR)

        let ids = (await repository.listCorrectionsFor([invoice.id])).map((one) => one.id).sort()

        assert.deepEqual(ids, [decrease.id, increase.id].sort(), 'a cancelled one is still listed')
        assert.deepEqual(
          (await repository.listCorrectionsFor([invoice.id, other.id])).length,
          3,
          `${elsewhere.number} was not listed for its own invoice`,
        )
        assert.deepEqual(await repository.listCorrectionsFor([]), [])
      })

      it('issues an increase as a transfer with its own due date', async () => {
        let { invoice, repository } = await issued()
        let dueDate = REFERENCE.add({ days: 14 })

        let document = await repository.issueCorrection(
          invoice.id,
          { ...correction, change: 3500_00, dueDate },
          EDITOR,
        )

        assert.equal(document.payment, 'bank')
        assert.equal(document.dueDate.toString(), dueDate.toString())
        assert.equal(invoiceState(document, REFERENCE), 'issued')
      })

      it('refuses an increase with no due date, or one before the issue date', async () => {
        let { invoice, repository } = await issued()

        await assert.rejects(
          () => repository.issueCorrection(invoice.id, { ...correction, change: 3500_00 }, EDITOR),
          (error: unknown) => isRepositoryError(error) && error.field === 'dueDate',
        )
        await assert.rejects(
          () =>
            repository.issueCorrection(
              invoice.id,
              { ...correction, change: 3500_00, dueDate: REFERENCE.subtract({ days: 1 }) },
              EDITOR,
            ),
          (error: unknown) => isRepositoryError(error) && error.field === 'dueDate',
        )
      })

      /* A receivable has to be closable: it takes a payment and a reminder like an invoice. */
      it('lets an increase be paid and reminded', async () => {
        let { invoice, repository } = await issued()
        let document = await repository.issueCorrection(
          invoice.id,
          { ...correction, change: 3500_00, dueDate: REFERENCE.add({ days: 14 }) },
          EDITOR,
        )

        let reminded = await repository.recordReminder(
          document.id,
          { isByHand: false, on: REFERENCE, to: 'ucetni@external.test', via: 'email' },
          ISSUED_BY,
        )
        assert.equal(reminded.reminders, 1)

        let paid = await repository.recordPayment(
          document.id,
          { actKey: null, amount: 3500_00, method: 'bank', on: REFERENCE },
          ISSUED_BY,
        )
        assert.equal(invoiceState(paid, REFERENCE), 'paid')
      })

      /* The corrected invoice's number is in the Údaje card and in the list, so a line
         naming it would carry nothing the screen does not — the same test as `issueInvoice`'s,
         run against the screen rather than against the lines around it. */
      it('opens its history with an actor and no number at all', async () => {
        let { invoice, repository } = await issued()

        let document = await repository.issueCorrection(invoice.id, correction, EDITOR)
        let event = document.history.at(-1)

        assert.equal(event?.kind, 'issued')
        assert.equal(event?.by, ISSUED_BY)
        assert.equal(event?.detail, '')
      })

      /* It corrects *that* document, so it has to name the same two sides even if the
       customer or the association has moved since. */
      it('copies both parties from the invoice it corrects', async () => {
        let { invoice, repository } = await issued()

        let document = await repository.issueCorrection(invoice.id, correction, EDITOR)

        assert.deepEqual(document.customer, invoice.customer)
        assert.deepEqual(document.issuer, invoice.issuer)
      })

      it('leaves the corrected invoice untouched', async () => {
        let { invoice, repository } = await issued()
        await repository.issueCorrection(invoice.id, correction, EDITOR)

        let original = await repository.getInvoice(invoice.id)
        assert.equal(original?.number, '20260001')
        assert.equal(original?.status, 'issued')
        assert.equal(original?.history.length, invoice.history.length)
      })

      it('refuses a draft, a correction of a correction, and an empty reason', async () => {
        let repository = emptyRepository()
        let openDraft = await repository.createDraft(draft(), ISSUED_BY)

        await assert.rejects(
          () => repository.issueCorrection(openDraft.id, correction, EDITOR),
          isRepositoryError,
        )

        let { invoice } = await issued(repository)
        let document = await repository.issueCorrection(invoice.id, correction, EDITOR)

        await assert.rejects(
          () => repository.issueCorrection(document.id, correction, EDITOR),
          isRepositoryError,
        )
        /* These two name the control they are about, which is what puts the sentence under a
           field rather than over the card. Both implementations reach it through the one copy
           in `invoice-transitions.ts`, so it is a store guarantee and belongs here. */
        await assert.rejects(
          () => repository.issueCorrection(invoice.id, { ...correction, reason: '  ' }, EDITOR),
          (error: unknown) => isRepositoryError(error) && error.field === 'reason',
        )
        await assert.rejects(
          () => repository.issueCorrection(invoice.id, { ...correction, change: 0 }, EDITOR),
          (error: unknown) => isRepositoryError(error) && error.field === 'amount',
        )
      })

      /*
       * The sharpest case of a press made twice: a payment written twice can be
       * taken back with *Vrátit mezi nezaplacené*, and a second `ODD` number cannot. The key
       * sits on the document the press made rather than on the invoice it corrects, which is
       * why this is a store guarantee and belongs here.
       */
      it('answers a repeated confirmation with the document the first press issued', async () => {
        let { invoice, repository } = await issued()
        let press = { ...correction, actKey: 'press-1' }

        let first = await repository.issueCorrection(invoice.id, press, EDITOR)
        let again = await repository.issueCorrection(
          invoice.id,
          { ...press, change: -9900, reason: 'Něco jiného' },
          EDITOR,
        )

        assert.equal(again.id, first.id)
        assert.equal(again.number, 'ODD20260001')
        assert.equal(again.total, -5000, 'the repeat restated the document it was answered with')

        let against = (await repository.listInvoices(REFERENCE.year)).filter(
          (document) => document.corrects?.id === invoice.id,
        )
        assert.equal(against.length, 1, 'the second press issued a document of its own')

        let next = await repository.issueCorrection(
          invoice.id,
          { ...correction, actKey: 'press-2' },
          EDITOR,
        )
        assert.equal(next.number, 'ODD20260002', 'the repeat spent a number out of the ODD run')
      })

      /* The other half of the rule: `assertCorrectable` allows correcting one invoice more than
         once, so what must not be collapsed is two drawings of the question — and an act with no
         question behind it carries no key, which recognises nothing, including another null. */
      it('takes two drawings of the same figures as two documents', async () => {
        let { invoice, repository } = await issued()

        let first = await repository.issueCorrection(
          invoice.id,
          { ...correction, actKey: 'press-1' },
          EDITOR,
        )
        let second = await repository.issueCorrection(
          invoice.id,
          { ...correction, actKey: 'press-2' },
          EDITOR,
        )
        let keyless = await repository.issueCorrection(invoice.id, correction, EDITOR)
        let keylessAgain = await repository.issueCorrection(invoice.id, correction, EDITOR)

        assert.deepEqual(
          [first.number, second.number, keyless.number, keylessAgain.number],
          ['ODD20260001', 'ODD20260002', 'ODD20260003', 'ODD20260004'],
        )
      })
    })

    /*
     * The one act a corrective document has of its own, and the thing that takes the invoice's
     * *vrátit …* addendum off it — so the guarantees a store has to make about it are the same
     * shape as the write-off's below: one date, idempotent on the press, refused where the
     * document is not one it can be recorded against.
     */
    describe('recordRefund', () => {
      let correction = {
        actKey: null,
        change: -5000,
        dueDate: null,
        issueDate: REFERENCE,
        reason: 'Plnění se neuskutečnilo',
      }

      /** An issued corrective document against a fresh invoice. */
      async function corrected(repository = emptyRepository()) {
        let { invoice } = await issued(repository)
        let document = await repository.issueCorrection(invoice.id, correction, EDITOR)

        return { document, invoice, repository }
      }

      it('records the day the money went back, and nothing else', async () => {
        let { document, repository } = await corrected()

        let refunded = await repository.recordRefund(
          document.id,
          { actKey: null, on: REFERENCE },
          ISSUED_BY,
        )

        assert.equal(refunded.refund?.on.toString(), REFERENCE.toString())
        assert.equal(refunded.total, document.total, 'the document’s own amount moved')
        assert.equal(invoiceState(refunded, REFERENCE), 'correction', 'the tag moved')
      })

      /* `7n` prints the figure inside the sentence — *Zapsáno vrácení 45 000 Kč* — so it rides
         on the entry rather than being spelled into the detail. */
      it('puts the amount on the history entry', async () => {
        let { document, repository } = await corrected()

        let refunded = await repository.recordRefund(
          document.id,
          { actKey: null, on: REFERENCE },
          ISSUED_BY,
        )
        let event = refunded.history.at(-1)

        assert.equal(event?.kind, 'refunded')
        /* The size, as the sentence reads it: the document stores the decrease below zero. */
        assert.equal(event?.amount, Math.abs(document.total))
        assert.equal(event?.by, ISSUED_BY)
      })

      /* A lost answer means the same press arrives twice, and the second one must keep
         the first one's date rather than moving it to whatever the form says now. */
      it('keeps the first press when the same confirmation arrives again', async () => {
        let { document, repository } = await corrected()
        let pressed = { actKey: 'press-1', on: REFERENCE }

        await repository.recordRefund(document.id, pressed, ISSUED_BY)
        let again = await repository.recordRefund(
          document.id,
          { ...pressed, on: REFERENCE.add({ days: 9 }) },
          ISSUED_BY,
        )

        assert.equal(again.refund?.on.toString(), REFERENCE.toString())
        assert.equal(
          again.history.filter((event) => event.kind === 'refunded').length,
          1,
          'the trail says the money went back twice',
        )
      })

      /* A different press is a different act, and there is no way back from this one — so the
         second answer is refused rather than quietly destroying the first. */
      it('refuses a second refund under a key of its own', async () => {
        let { document, repository } = await corrected()
        await repository.recordRefund(document.id, { actKey: 'press-1', on: REFERENCE }, ISSUED_BY)

        await assert.rejects(
          () =>
            repository.recordRefund(
              document.id,
              { actKey: 'press-2', on: REFERENCE.add({ days: 1 }) },
              ISSUED_BY,
            ),
          /už je zapsané a nelze ho upravit ani zrušit/,
        )
      })

      it('refuses an invoice, which has payments rather than refunds', async () => {
        let { invoice, repository } = await issued()

        await assert.rejects(
          () => repository.recordRefund(invoice.id, { actKey: null, on: REFERENCE }, ISSUED_BY),
          /lze zapsat jen u opravného dokladu/,
        )
      })

      /* An increase is paid rather than refunded. */
      it('refuses a corrective document that raises the invoice', async () => {
        let { invoice, repository } = await issued()
        let increase = await repository.issueCorrection(
          invoice.id,
          { ...correction, change: 3500_00, dueDate: REFERENCE.add({ days: 14 }) },
          EDITOR,
        )

        await assert.rejects(
          () => repository.recordRefund(increase.id, { actKey: null, on: REFERENCE }, ISSUED_BY),
          /jen u opravného dokladu, který snižuje částku faktury/,
        )
      })

      /* Storno is the way out of a corrective document issued by mistake (`7j`), and nothing is
         owed back on a document that no longer stands. */
      it('refuses a cancelled corrective document', async () => {
        let { document, repository } = await corrected()
        await repository.cancelInvoice(document.id, ISSUED_BY)

        await assert.rejects(
          () => repository.recordRefund(document.id, { actKey: null, on: REFERENCE }, ISSUED_BY),
          /opravný doklad je stornovaný/,
        )
      })
    })

    describe('writeOff', () => {
      let reason = { actKey: null, on: REFERENCE, reason: 'Odběratel v likvidaci' }

      /* As for a payment above — here nothing is doubled, but the date and the reason
         would be overwritten by the second press and the trail would carry it twice. */
      it('keeps the first press when the same confirmation arrives again', async () => {
        let { invoice, repository } = await issued()
        let pressed = { actKey: 'press-1', on: REFERENCE, reason: 'Odběratel v likvidaci' }

        await repository.writeOff(invoice.id, pressed, ISSUED_BY)
        let again = await repository.writeOff(
          invoice.id,
          { ...pressed, on: REFERENCE.add({ days: 9 }), reason: 'Něco jiného' },
          ISSUED_BY,
        )

        assert.equal(again.writeOff?.on.toString(), REFERENCE.toString())
        assert.equal(again.writeOff?.reason, 'Odběratel v likvidaci')
        assert.equal(
          again.history.filter((event) => event.kind === 'written-off').length,
          1,
          'the trail says it was written off twice',
        )
      })

      /* The distinction the design insists on: cancelling voids the document, writing
       off only stops chasing it. */
      it('leaves the document, its number and its amount alone', async () => {
        let { invoice, repository } = await issued()

        let off = await repository.writeOff(invoice.id, reason, ISSUED_BY)

        assert.equal(off.status, 'issued', 'the document itself has not moved')
        assert.equal(off.number, '20260001')
        assert.equal(off.total, invoice.total)
        assert.equal(invoiceState(off, REFERENCE), 'uncollectible')
      })

      it('stops it being owed, and stops it being overdue', async () => {
        let { invoice, repository } = await issued()
        let afterDue = invoice.dueDate.add({ days: 30 })

        assert.equal(invoiceState(invoice, afterDue), 'overdue')

        let off = await repository.writeOff(invoice.id, reason, ISSUED_BY)

        assert.ok(!isOutstanding(off))
        assert.equal(invoiceState(off, afterDue), 'uncollectible')
      })

      it('records the amount and the reason in the history', async () => {
        let { invoice, repository } = await issued()
        let part = 5000
        await repository.recordPayment(
          invoice.id,
          { actKey: null, amount: part, method: 'bank', on: REFERENCE },
          ISSUED_BY,
        )
        let off = await repository.writeOff(invoice.id, reason, ISSUED_BY)

        assert.equal(off.history.at(-1)?.kind, 'written-off')
        assert.equal(off.history.at(-1)?.amount, invoice.total - part, 'not what was outstanding')
        assert.equal(off.history.at(-1)?.detail, 'Odběratel v likvidaci')
      })

      it('goes back, and the trail keeps both lines', async () => {
        let { invoice, repository } = await issued()
        await repository.writeOff(invoice.id, reason, ISSUED_BY)

        let back = await repository.reverseWriteOff(invoice.id, ISSUED_BY)

        assert.equal(back.writeOff, null)
        assert.ok(isOutstanding(back))
        assert.deepEqual(
          back.history.slice(-2).map((event) => [event.kind, event.amount]),
          [
            ['written-off', invoice.total],
            ['restored', invoice.total],
          ],
        )
      })

      it('goes back on its own when a payment arrives', async () => {
        let { invoice, repository } = await issued()
        let part = 5000
        await repository.writeOff(invoice.id, reason, ISSUED_BY)

        let paid = await repository.recordPayment(
          invoice.id,
          { actKey: null, amount: part, method: 'bank', on: REFERENCE },
          ISSUED_BY,
        )

        assert.equal(paid.writeOff, null)
        assert.equal(invoiceState(paid, REFERENCE), 'partial')
        assert.equal(amountOutstanding(paid), invoice.total - part)
        assert.deepEqual(
          paid.history.slice(-3).map((event) => [event.kind, event.amount]),
          [
            ['written-off', invoice.total],
            ['paid', part],
            ['restored', invoice.total],
          ],
        )
      })

      it('refuses a draft, a settled invoice and an empty reason', async () => {
        let repository = emptyRepository()
        let openDraft = await repository.createDraft(draft(), ISSUED_BY)
        await assert.rejects(
          () => repository.writeOff(openDraft.id, reason, ISSUED_BY),
          isRepositoryError,
        )

        let { invoice } = await issued(repository)
        await assert.rejects(
          () => repository.writeOff(invoice.id, { ...reason, reason: ' ' }, ISSUED_BY),
          isRepositoryError,
        )

        await repository.recordPayment(
          invoice.id,
          { actKey: null, amount: invoice.total, method: 'bank', on: REFERENCE },
          ISSUED_BY,
        )
        await assert.rejects(
          () => repository.writeOff(invoice.id, reason, ISSUED_BY),
          isRepositoryError,
        )
      })
    })

    describe('returnForCorrection', () => {
      let returned = { actKey: null, on: REFERENCE, reason: 'Chybí číslo projektu' }

      async function sent(repository = emptyRepository()) {
        let { invoice } = await issued(repository)
        return {
          invoice: await repository.recordSent(
            invoice.id,
            {
              isByHand: false,
              on: REFERENCE,
              to: 'ucetni@external.test',
              versionNumber: null,
              via: 'email',
            },
            ISSUED_BY,
          ),
          repository,
        }
      }

      /* The second press would move the date and the reason the covering e-mail is
         built from, and add a second *vráceno k opravě* to the trail. */
      it('keeps the first press when the same confirmation arrives again', async () => {
        let { invoice, repository } = await sent()
        let pressed = { actKey: 'press-1', on: REFERENCE, reason: 'Chybí číslo projektu' }

        await repository.returnForCorrection(invoice.id, pressed, ISSUED_BY)
        let again = await repository.returnForCorrection(
          invoice.id,
          { ...pressed, on: REFERENCE.add({ days: 4 }), reason: 'Špatná adresa' },
          ISSUED_BY,
        )

        assert.equal(again.returnedForCorrection?.on.toString(), REFERENCE.toString())
        assert.equal(again.returnedForCorrection?.reason, 'Chybí číslo projektu')
        assert.equal(
          again.history.filter((event) => event.kind === 'returned').length,
          1,
          'the trail says it came back twice',
        )
      })

      /* The whole point: a sent invoice is locked, and this is the one door into it. */
      it('unlocks a sent invoice for editing', async () => {
        let { invoice, repository } = await sent()

        assert.equal(editMode(invoice), 'locked')

        let back = await repository.returnForCorrection(invoice.id, returned, ISSUED_BY)

        assert.equal(editMode(back), 'recorded')
        assert.equal(invoiceState(back, REFERENCE), 'correcting')
        assert.equal(back.history.at(-1)?.detail, 'Chybí číslo projektu')
      })

      /* Amber over red: what this row needs is a correction, not a reminder. */
      it('outranks being overdue', async () => {
        let { invoice, repository } = await sent()
        let afterDue = invoice.dueDate.add({ days: 30 })

        let back = await repository.returnForCorrection(invoice.id, returned, ISSUED_BY)
        assert.equal(invoiceState(back, afterDue), 'correcting')
      })

      it('clears when the corrected invoice goes out again', async () => {
        let { invoice, repository } = await sent()
        await repository.returnForCorrection(invoice.id, returned, ISSUED_BY)

        let resent = await repository.recordSent(
          invoice.id,
          {
            isByHand: false,
            on: REFERENCE,
            to: 'ucetni@external.test',
            versionNumber: null,
            via: 'email',
          },
          ISSUED_BY,
        )

        assert.equal(resent.returnedForCorrection, null)
        assert.equal(invoiceState(resent, REFERENCE), 'sent')
      })

      /*
       * `editMode` reporting `recorded` has to mean the save actually goes through.
       * The two were written separately and disagreed: the mode said the document
       * was open and the store still refused it as sent, which made the whole
       * transition decorative — it unlocked a door onto a wall.
       */
      it('lets the correction actually be saved, and records what moved', async () => {
        let { invoice, repository } = await sent()
        await repository.returnForCorrection(invoice.id, returned, ISSUED_BY)

        let corrected = await repository.updateInvoice(
          invoice.id,
          draft({ note: 'Doplněno číslo projektu' }),
          ISSUED_BY,
        )

        assert.equal(corrected.note, 'Doplněno číslo projektu')
        assert.equal(corrected.number, invoice.number, 'the number does not move')
        assert.equal(corrected.issueDate.toString(), invoice.issueDate.toString())
        assert.equal(corrected.history.at(-1)?.kind, 'edited')
      })

      /* Still locked while it has not been returned — that is what unlocks it. */
      it('leaves a sent invoice that was never returned locked', async () => {
        let { invoice, repository } = await sent()

        await assert.rejects(
          () => repository.updateInvoice(invoice.id, draft({ note: 'Nelze' }), ISSUED_BY),
          isRepositoryError,
        )
      })

      /* Editing the amount would break the match with the bank statement, so the
       answer there is a corrective document instead. */
      it('refuses once a payment sits against it', async () => {
        let { invoice, repository } = await sent()
        await repository.recordPayment(
          invoice.id,
          { actKey: null, amount: 1000, method: 'bank', on: REFERENCE },
          ISSUED_BY,
        )

        await assert.rejects(
          () => repository.returnForCorrection(invoice.id, returned, ISSUED_BY),
          isRepositoryError,
        )
      })

      it('refuses an invoice that was never sent, and an empty reason', async () => {
        let { invoice, repository } = await issued()
        await assert.rejects(
          () => repository.returnForCorrection(invoice.id, returned, ISSUED_BY),
          isRepositoryError,
        )

        let other = await sent(repository)
        await assert.rejects(
          () =>
            repository.returnForCorrection(
              other.invoice.id,
              { ...returned, reason: '' },
              ISSUED_BY,
            ),
          isRepositoryError,
        )
      })
    })

    /*
     * `8b`: the day a send by hand gives belongs on the entry, not only on the invoice —
     * `sentOn` holds the latest, so a second send would relabel the first. The app's own send
     * carries none, which is what later reads as *zaznamenáno ručně*.
     */
    describe('a send recorded by hand', () => {
      it("keeps the day it was given, and the app's own send keeps none", async () => {
        let { invoice, repository } = await issued()
        let lastWeek = REFERENCE.subtract({ days: 7 })

        let byHand = await repository.recordSent(
          invoice.id,
          { isByHand: true, on: lastWeek, to: '', versionNumber: null, via: 'email' },
          ISSUED_BY,
        )
        assert.equal(byHand.history.at(-1)?.occurredOn?.toString(), lastWeek.toString())
        assert.equal(byHand.history.at(-1)?.detail, '')

        let byApp = await repository.recordSent(
          invoice.id,
          {
            isByHand: false,
            on: REFERENCE,
            to: 'ucetni@external.test',
            versionNumber: null,
            via: 'email',
          },
          ISSUED_BY,
        )
        assert.equal(byApp.history.at(-1)?.occurredOn, null)
      })
    })

    describe('recordReminder', () => {
      it('counts up and writes history', async () => {
        let { invoice, repository } = await issued()
        await repository.recordSent(
          invoice.id,
          { isByHand: false, on: REFERENCE, to: '', versionNumber: null, via: 'email' },
          ISSUED_BY,
        )

        let reminded = await repository.recordReminder(
          invoice.id,
          { isByHand: false, on: REFERENCE, to: 'ucetni@external.test', via: 'email' },
          ISSUED_BY,
        )
        assert.equal(reminded.reminders, 1)
        assert.equal(reminded.history.at(-1)?.kind, 'reminded')
        assert.equal(reminded.history.at(-1)?.detail, 'ucetni@external.test')
      })

      /*
       * `8c`: the branch has asked for the channel and the day since it was drawn. A store has to keep them, and keep the counter moving — a reminder that
       * went out in an envelope is one that happened.
       */
      it('keeps a reminder made by hand, with its channel, its day and no address', async () => {
        let { invoice, repository } = await issued()
        let byHand = REFERENCE.subtract({ days: 3 })

        let reminded = await repository.recordReminder(
          invoice.id,
          { isByHand: true, on: byHand, to: '', via: 'post' },
          ISSUED_BY,
        )

        let entry = reminded.history.at(-1)
        assert.equal(reminded.reminders, 1)
        assert.equal(entry?.channel, 'post')
        assert.equal(entry?.occurredOn?.toString(), byHand.toString())
        assert.equal(entry?.detail, '', 'a record the app did not make claims an address')
      })

      it('refuses a reminder for something already paid', async () => {
        let { invoice, repository } = await issued()
        await repository.recordPayment(
          invoice.id,
          { actKey: null, amount: invoice.total, method: 'bank', on: REFERENCE },
          ISSUED_BY,
        )

        await assert.rejects(
          () =>
            repository.recordReminder(
              invoice.id,
              { isByHand: false, on: REFERENCE, to: '', via: 'email' },
              ISSUED_BY,
            ),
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
          ISSUED_BY,
        )

        let noted = await repository.setInternalNote(
          invoice.id,
          'Platba přišla z jiného účtu',
          ISSUED_BY,
        )
        assert.equal(noted.internalNote, 'Platba přišla z jiného účtu')
        assert.equal(noted.history.at(-1)?.detail, 'interní poznámka')
      })

      it('writes no history when the note is unchanged', async () => {
        let { invoice, repository } = await issued()
        let before = invoice.history.length

        let noted = await repository.setInternalNote(invoice.id, '', ISSUED_BY)
        assert.equal(noted.history.length, before)
      })
    })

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
        let repository = emptyRepository()
        let saved = await repository.createDraft(
          draft({ delivery: 'print', payment: 'cash' }),
          ISSUED_BY,
        )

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
        let repository = emptyRepository()
        let customer = await repository.createCustomer(detailed({ payment: 'cash' }), ISSUED_BY)
        let created = await repository.createDraft(
          draft({ customerId: customer.id, payment: 'cash' }),
          ISSUED_BY,
        )
        let invoice = await repository.issueInvoice(created.id, EDITOR)

        await repository.updateCustomer(customer.id, detailed({ payment: 'bank' }), ISSUED_BY)

        assert.equal((await repository.getInvoice(invoice.id))?.payment, 'cash')
      })

      it('makes the rounded figure the amount due, not a way of printing it', async () => {
        let repository = emptyRepository()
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

        let saved = await repository.createDraft(
          draft({ items: lines, rounding: 'crowns' }),
          ISSUED_BY,
        )

        let read = await repository.getInvoice(saved.id)
        assert.equal(read?.total, 840000)
        assert.equal(read?.rounding, 'crowns')
      })

      it('leaves the sum alone on an invoice that does not round', async () => {
        let repository = emptyRepository()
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

        let saved = await repository.createDraft(draft({ items: lines }), ISSUED_BY)

        assert.equal((await repository.getInvoice(saved.id))?.total, 839960)
      })

      /* Editing must re-round: a line changed is a total changed, and half of one is a bug. */
      it('rounds again when the lines are edited', async () => {
        let repository = emptyRepository()
        let saved = await repository.createDraft(draft({ rounding: 'crowns' }), ISSUED_BY)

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
          ISSUED_BY,
        )

        assert.equal(edited.total, 12300)
      })

      it('carries a purchase order onto the document and back', async () => {
        let repository = emptyRepository()
        let saved = await repository.createDraft(draft({ orderNumber: 'OBJ‑2026‑114' }), ISSUED_BY)

        assert.equal((await repository.getInvoice(saved.id))?.orderNumber, 'OBJ‑2026‑114')
      })

      it('keeps every field of the details tab across a round trip', async () => {
        let repository = emptyRepository()
        let saved = await repository.createCustomer(detailed(), ISSUED_BY)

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
        let repository = emptyRepository()
        let saved = await repository.createCustomer(detailed(), 'Marek Vzorový')

        assert.equal(saved.created?.by, 'Marek Vzorový')
        assert.ok(saved.created?.on instanceof Temporal.PlainDate)
        // Stamped too, so "Změněno" never reads as untouched on a record somebody typed.
        assert.equal(saved.updated?.by, 'Marek Vzorový')
      })

      it('moves Změněno on an edit and leaves Založeno where it was', async () => {
        let repository = emptyRepository()
        let saved = await repository.createCustomer(detailed(), 'Marek Vzorový')

        let edited = await repository.updateCustomer(
          saved.id,
          detailed({ dueDays: 30 }),
          'Eva Vzorová',
        )

        assert.deepEqual(edited.created, saved.created)
        assert.equal(edited.updated?.by, 'Eva Vzorová')
      })

      it('deletes a customer nobody ever billed', async () => {
        let repository = emptyRepository()
        let saved = await repository.createCustomer(detailed(), ISSUED_BY)

        await repository.deleteCustomer(saved.id)

        assert.equal(await repository.getCustomer(saved.id), null)
      })

      /*
       * The refusal lives here and not only on the screen, because the screen can be out of
       * date by the time the button is pressed — an invoice may have been issued in another
       * tab since it was drawn.
       */
      it('refuses to delete one with an invoice, whatever the screen said', async () => {
        let repository = emptyRepository()
        let saved = await repository.createCustomer(detailed(), ISSUED_BY)
        await repository.createDraft(draft({ customerId: saved.id }), ISSUED_BY)

        await assert.rejects(() => repository.deleteCustomer(saved.id), /archivovat/)
        assert.notEqual(await repository.getCustomer(saved.id), null)
      })

      /* A rule is the record of where its invoices came from, even after it has ended. */
      it('refuses to delete one that holds a rule', async () => {
        let repository = emptyRepository()
        let saved = await repository.createCustomer(detailed(), ISSUED_BY)
        let created = await repository.createRecurrencePlan(saved.id, {
          end: { kind: 'when-switched-off' },
          items: [
            { description: 'Nájem', position: 1, quantity: 1, unit: 'ks', unitPrice: 100000 },
          ],
          name: 'Nájem sálu',
          orderNumber: '',
          outcome: 'issued',
          period: 'monthly',
          startsOn: REFERENCE,
        })
        await repository.endRecurrence(created.id, ISSUED_BY)

        await assert.rejects(() => repository.deleteCustomer(saved.id), /archivovat/)
      })

      it('archives rather than deletes, and drops the record from the pickers', async () => {
        let repository = createRepository(createSeedState(REFERENCE))
        let [first] = await repository.listCustomers()

        await repository.setCustomerArchived(first!.id, true, ISSUED_BY)

        let names = (await repository.listCustomers()).map((customer) => customer.name)
        assert.ok(!names.includes(first!.name))

        // Still there, because its invoices have to stay findable.
        assert.notEqual(await repository.getCustomer(first!.id), null)
      })

      it('sorts the summaries by what is owed, largest first', async () => {
        let repository = createRepository(createSeedState(REFERENCE))
        let summaries = await repository.listCustomerSummaries(2026, REFERENCE)
        let owed = summaries.map((summary) => summary.outstanding)

        assert.deepEqual(
          owed,
          [...owed].sort((left, right) => right - left),
        )
      })
    })

    describe('recurrence', () => {
      /*
       * The reason the number lives on the rule: nobody is there when the scheduler runs,
       * so an order typed once has to reach every invoice the rule ever writes.
       */
      it("stamps the rule's purchase order onto what the scheduler writes", async () => {
        let repository = emptyRepository()
        let saved = await repository.createCustomer(customer(), ISSUED_BY)
        await repository.createRecurrencePlan(
          saved.id,
          plan({ orderNumber: 'OBJ‑2026‑114', startsOn: REFERENCE }),
        )

        let [written] = await repository.runDueRecurrences(REFERENCE)

        assert.equal(written?.orderNumber, 'OBJ‑2026‑114')
      })

      /** A customer complete enough to invoice, which is the interesting default. */
      function customer(overrides: Partial<CustomerDraft> = {}): CustomerDraft {
        return {
          ccEmail: '',
          city: 'Praha 4',
          contactName: '',
          delivery: 'email',
          dueDays: null,
          email: 'hospodarka@skola11.external.test',
          founder: '',
          identificationNumber: '10000006',
          name: 'ZŠ Příklad 11',
          note: '',
          payment: 'bank',
          phone: '',
          rounding: 'none' as const,
          street: 'Příkladná 12',
          taxNumber: '',
          zip: '000 06',
          ...overrides,
        }
      }

      /** The design's plan from `1p` (40 Odběratel - opakování): monthly, from the 1st, `{mesic} {rok}`
          in the line. */
      function plan(overrides: Partial<RecurrencePlanDraft> = {}): RecurrencePlanDraft {
        return {
          end: { kind: 'when-switched-off' },
          items: [
            {
              description: 'Vedení kroužku školních médií — {mesic} {rok}',
              position: 1,
              quantity: 1,
              unit: 'ks',
              unitPrice: 450000,
            },
          ],
          name: 'Vedení kroužku školních médií',
          orderNumber: '',
          outcome: 'issued',
          period: 'monthly',
          startsOn: Temporal.PlainDate.from('2026-08-01'),
          ...overrides,
        }
      }

      /** A customer with a plan against it, which is what every case here starts from. */
      async function planned(
        customerOverrides: Partial<CustomerDraft> = {},
        planOverrides: Partial<RecurrencePlanDraft> = {},
      ) {
        let repository = emptyRepository()
        let saved = await repository.createCustomer(customer(customerOverrides), ISSUED_BY)
        let stored = await repository.createRecurrencePlan(saved.id, plan(planOverrides))

        return { customer: saved, plan: stored, repository }
      }

      const AUGUST = Temporal.PlainDate.from('2026-08-01')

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
        let repository = emptyRepository()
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
          let repository = emptyRepository()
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
          let repository = emptyRepository()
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
          let repository = emptyRepository()
          let saved = await repository.createCustomer(customer(), ISSUED_BY)
          await repository.createRecurrencePlan(saved.id, plan({ name: 'Kroužek' }))
          await repository.createRecurrencePlan(saved.id, plan({ name: 'Nájem sálu' }))

          assert.equal((await repository.runDueRecurrences(AUGUST)).length, 2)
        })

        it('edits the one it was asked for and leaves the other alone', async () => {
          let repository = emptyRepository()
          let saved = await repository.createCustomer(customer(), ISSUED_BY)
          let club = await repository.createRecurrencePlan(saved.id, plan({ name: 'Kroužek' }))
          let hall = await repository.createRecurrencePlan(saved.id, plan({ name: 'Nájem sálu' }))

          await repository.updateRecurrencePlan(club.id, plan({ name: 'Kroužek médií' }))

          assert.equal((await repository.getRecurrencePlan(club.id))?.name, 'Kroužek médií')
          assert.equal((await repository.getRecurrencePlan(hall.id))?.name, 'Nájem sálu')
        })

        it('switches every one of them off when the customer is archived', async () => {
          let repository = emptyRepository()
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
      })

      it('refuses a plan with no name, because the panel lists it by one', async () => {
        let repository = emptyRepository()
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
          let repository = emptyRepository()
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
        let repository = emptyRepository()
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
        let repository = emptyRepository()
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
              items: [
                { description: 'Jediná', position: 1, quantity: 3, unit: 'h', unitPrice: 20000 },
              ],
            }),
          )

          assert.equal(updated.items.length, 1)
          assert.equal(updated.items[0]?.description, 'Jediná')
        })
      })

      describe('the scheduler tick', () => {
        it('issues the invoice on the day, with a number already spent', async () => {
          let { repository } = await planned()

          let [invoice] = await repository.runDueRecurrences(AUGUST)

          assert.equal(invoice?.status, 'issued')
          assert.equal(invoice?.number, '20260001')
          assert.equal(invoice?.issueDate.toString(), '2026-08-01')
          assert.equal(invoice?.total, 450000)
        })

        it('writes nothing before the day arrives', async () => {
          let { repository } = await planned()

          assert.deepEqual(await repository.runDueRecurrences(REFERENCE), [])
        })

        /*
         * Nobody is signed in at four in the morning, so Nastavení names who signs for the
         * association. The document carries that person; the history keeps the scheduler,
         * because what a customer needs to read and what an audit needs to know are two
         * different answers.
         */
        it('issues under the account named to sign for the association', async () => {
          let { repository } = await planned()
          let hana = await repository.upsertGoogleAccount(
            {
              displayName: 'Hana Vzorová',
              email: 'hana@vednemesicnik.test',
              providerId: 'google-hana',
            },
            now(),
          )
          await repository.saveAccountSignature(hana.id, {
            fileName: 'podpis.png',
            key: 'f'.repeat(64),
          })
          await repository.saveAccountIssuerLabel(hana.id, 'Vystavila')
          await repository.saveSettings({
            ...(await repository.getSettings()),
            signingAccountId: hana.id,
          })

          let [invoice] = await repository.runDueRecurrences(AUGUST)

          assert.equal(invoice?.issuedBy, 'Hana Vzorová')
          assert.equal(invoice?.issuer.signature?.key, 'f'.repeat(64))
          assert.equal(
            invoice?.issuerLabel,
            'Vystavila',
            'the word comes from the same account as the name it stands in front of',
          )
          assert.equal(
            invoice?.history.find((event) => event.kind === 'issued')?.by,
            'Plánovač',
            'the audit trail keeps the machine that did it',
          )
        })

        /* Holding up money for a picture is the worse failure — and the document names
           nobody rather than naming the machine, which is what makes its signature strip
           disappear instead of printing *Vystavil: Plánovač*. */
        it('issues anyway when nobody has been named to sign, and names nobody', async () => {
          let { repository } = await planned()

          let [invoice] = await repository.runDueRecurrences(AUGUST)

          assert.equal(invoice?.status, 'issued')
          assert.equal(invoice?.issuer.signature, null)
          assert.equal(invoice?.issuedBy, '')
          assert.equal(
            invoice?.history.find((event) => event.kind === 'issued')?.by,
            'Plánovač',
            'the history still records the machine that did it',
          )
        })

        /* "Cena se bere odsud, ne z poslední faktury." */
        it('fills {mesic} in from the date the invoice is issued under', async () => {
          let { repository } = await planned()
          await repository.runDueRecurrences(AUGUST)

          let [invoice] = await repository.runDueRecurrences(Temporal.PlainDate.from('2026-09-01'))

          assert.equal(invoice?.items[0]?.description, 'Vedení kroužku školních médií — září 2026')
        })

        it('writes nothing the second time it runs on the same day', async () => {
          let { repository } = await planned()
          await repository.runDueRecurrences(AUGUST)

          assert.deepEqual(await repository.runDueRecurrences(AUGUST), [])
        })

        it('counts the invoice against the plan', async () => {
          let { plan: created, repository } = await planned()
          await repository.runDueRecurrences(AUGUST)

          let stored = await repository.getRecurrencePlan(created.id)
          assert.equal(stored?.issued, 1)
          assert.equal(stored?.lastIssuedOn?.toString(), '2026-08-01')
        })

        it('leaves a draft when that is what the plan asks for', async () => {
          let { repository } = await planned({}, { outcome: 'draft' })

          let [invoice] = await repository.runDueRecurrences(AUGUST)

          assert.equal(invoice?.status, 'draft')
          assert.equal(invoice?.number, null)
        })

        /*
         * The design's safety catch: "Když odběrateli chybí povinné údaje, plánovač
         * místo vystavení nechá koncept." The invoice still gets written, because the
         * work was done — what is withheld is the accounting act.
         */
        it('leaves a draft for a customer missing its billing details', async () => {
          let { repository } = await planned({ city: '', street: '', zip: '' })

          let [invoice] = await repository.runDueRecurrences(AUGUST)

          assert.equal(invoice?.status, 'draft')
          assert.equal(invoice?.number, null)
        })

        it('takes the customer address as it stands today, not as it once was', async () => {
          let { customer: saved, repository } = await planned()
          await repository.updateCustomer(saved.id, customer({ street: 'Nová 9' }), ISSUED_BY)

          let [invoice] = await repository.runDueRecurrences(AUGUST)

          assert.equal(invoice?.customer.street, 'Nová 9')
          assert.equal(invoice?.customerId, saved.id)
        })

        it('uses the customer term for the due date when it has one', async () => {
          let { repository } = await planned({ dueDays: 30 })

          let [invoice] = await repository.runDueRecurrences(AUGUST)

          assert.equal(invoice?.dueDate.toString(), '2026-08-31')
        })

        it('stops once the plan has issued as many as it promised', async () => {
          let { plan: created, repository } = await planned(
            {},
            { end: { count: 2, kind: 'after-count' } },
          )

          await repository.runDueRecurrences(AUGUST)
          await repository.runDueRecurrences(Temporal.PlainDate.from('2026-09-01'))
          let third = await repository.runDueRecurrences(Temporal.PlainDate.from('2026-10-01'))

          assert.deepEqual(third, [])
          assert.equal((await repository.getRecurrencePlan(created.id))?.issued, 2)
        })

        it('stops once the end date has passed', async () => {
          let { repository } = await planned(
            {},
            { end: { kind: 'on-date', on: Temporal.PlainDate.from('2026-08-31') } },
          )
          await repository.runDueRecurrences(AUGUST)

          assert.deepEqual(
            await repository.runDueRecurrences(Temporal.PlainDate.from('2026-09-01')),
            [],
          )
        })

        it('leaves an archived customer alone', async () => {
          let { customer: saved, repository } = await planned()
          await repository.setCustomerArchived(saved.id, true, ISSUED_BY)

          assert.deepEqual(await repository.runDueRecurrences(AUGUST), [])
        })

        /*
         * The design says it twice and means both halves: archiving pauses the plan, and
         * restoring the customer does not start it again. Skipping archived customers at
         * tick time alone would leave the plan reading as running and quietly resume it
         * the moment somebody brought the customer back.
         */
        it('switches the plan off when the customer is archived, naming who did it', async () => {
          let { customer: saved, plan: created, repository } = await planned()

          await repository.setCustomerArchived(saved.id, true, ISSUED_BY)

          let plan = await repository.getRecurrencePlan(created.id)
          assert.equal(plan?.paused?.by, ISSUED_BY)
        })

        it('does not start the plan again when the customer comes back from the archive', async () => {
          let { customer: saved, plan: created, repository } = await planned()
          await repository.setCustomerArchived(saved.id, true, ISSUED_BY)

          await repository.setCustomerArchived(saved.id, false, ISSUED_BY)

          assert.notEqual((await repository.getRecurrencePlan(created.id))?.paused, null)
          assert.deepEqual(await repository.runDueRecurrences(AUGUST), [])
        })

        /* Archiving a customer who never had a standing order is not an error. */
        it('archives a customer with no plan without complaining', async () => {
          let repository = emptyRepository()
          let saved = await repository.createCustomer(customer(), ISSUED_BY)

          await repository.setCustomerArchived(saved.id, true, ISSUED_BY)

          assert.deepEqual(await repository.listCustomerRecurrencePlans(saved.id), [])
        })

        it('spends a different number for every plan due on the same day', async () => {
          let { repository } = await planned()
          let other = await repository.createCustomer(customer({ name: 'ZŠ Příklad 6' }), ISSUED_BY)
          await repository.createRecurrencePlan(other.id, plan())

          let invoices = await repository.runDueRecurrences(AUGUST)
          let numbers = invoices.map((invoice) => invoice.number)

          assert.equal(invoices.length, 2)
          assert.equal(new Set(numbers).size, 2)
        })

        it('leaves the invoice where the rest of the app can find it', async () => {
          let { customer: saved, repository } = await planned()
          let [invoice] = await repository.runDueRecurrences(AUGUST)

          let stored = await repository.getInvoice(invoice!.id)
          assert.equal(stored?.number, invoice?.number)
          assert.deepEqual(
            (await repository.listInvoicesForCustomer(saved.id)).map((one) => one.id),
            [invoice?.id],
          )
        })
      })

      describe('listing the plans', () => {
        it('lists every plan there is, in customer name order', async () => {
          let repository = emptyRepository()
          let second = await repository.createCustomer(
            customer({ name: 'Zámek Příklad' }),
            ISSUED_BY,
          )
          let first = await repository.createCustomer(customer({ name: 'Archiv města' }), ISSUED_BY)
          await repository.createRecurrencePlan(second.id, plan())
          await repository.createRecurrencePlan(first.id, plan())

          assert.deepEqual(
            (await repository.listRecurrencePlans()).map((one) => one.customerId),
            [first.id, second.id],
          )
        })

        it('carries the seeded plans, running and paused', async () => {
          let repository = createRepository(createSeedState(REFERENCE))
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
          let repository = emptyRepository()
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

    /* The read *Zaplaceno* is built on, and the reason it is not `listInvoices`: that one is
       the year of the document, and this one is the day of the money. */
    describe('listInvoicesPaidBetween', () => {
      it('finds an invoice by its payment’s date, whatever year it was issued in', async () => {
        let repository = emptyRepository()
        let december = await issued(repository, {
          dueDate: Temporal.PlainDate.from('2025-12-29'),
          issueDate: Temporal.PlainDate.from('2025-12-15'),
        })
        let july = await issued(repository)

        await repository.recordPayment(
          december.invoice.id,
          {
            actKey: null,
            amount: 5000,
            method: 'bank',
            on: Temporal.PlainDate.from('2026-01-05'),
          },
          ISSUED_BY,
        )
        await repository.recordPayment(
          july.invoice.id,
          {
            actKey: null,
            amount: 5000,
            method: 'bank',
            on: Temporal.PlainDate.from('2027-01-05'),
          },
          ISSUED_BY,
        )

        let found = await repository.listInvoicesPaidBetween(
          Temporal.PlainDate.from('2026-01-01'),
          Temporal.PlainDate.from('2026-12-31'),
        )

        assert.deepEqual(
          found.map((invoice) => invoice.id),
          [december.invoice.id],
        )
        assert.ok(
          (await repository.listInvoices(2025)).some((one) => one.id === december.invoice.id),
          'the payment moved the invoice out of the year it was issued in',
        )
      })

      it('includes a payment on either end of the range', async () => {
        let repository = emptyRepository()
        let first = await issued(repository)
        let last = await issued(repository)

        for (let [invoice, on] of [
          [first.invoice, '2026-07-01'],
          [last.invoice, '2026-07-31'],
        ] as const) {
          await repository.recordPayment(
            invoice.id,
            {
              actKey: null,
              amount: 5000,
              method: 'bank',
              on: Temporal.PlainDate.from(on),
            },
            ISSUED_BY,
          )
        }

        let found = await repository.listInvoicesPaidBetween(
          Temporal.PlainDate.from('2026-07-01'),
          Temporal.PlainDate.from('2026-07-31'),
        )
        assert.equal(found.length, 2)

        let none = await repository.listInvoicesPaidBetween(
          Temporal.PlainDate.from('2026-07-02'),
          Temporal.PlainDate.from('2026-07-30'),
        )
        assert.deepEqual(none, [])
      })
    })

    describe('missing invoices', () => {
      it('returns null rather than throwing on a read', async () => {
        let repository = emptyRepository()
        assert.equal(await repository.getInvoice('nope'), null)
      })

      it('rejects a write with a readable message', async () => {
        let repository = emptyRepository()
        await assert.rejects(() => repository.removePayments('nope', ISSUED_BY), /neexistuje/)
      })
    })

    describe('the seeded data', () => {
      it('keeps the gap left by a removed invoice', async () => {
        let repository = createRepository(createSeedState(REFERENCE))
        let invoices = await repository.listInvoices(2026)
        let numbers = invoices.map((invoice) => invoice.number)

        assert.ok(!numbers.includes('20260005'), 'the fixture models a removed invoice')

        // And the next number must step over the gap, not fill it.
        let next = await issued(repository)
        assert.equal(next.invoice.number, '20260014')
      })

      it('lists invoices newest first, with drafts on top', async () => {
        let repository = createRepository(createSeedState(REFERENCE))
        let invoices = await repository.listInvoices(2026)

        assert.ok(invoices.length > 0)
        assert.ok(invoices.every((invoice) => invoice.issueDate.year === 2026))
        assert.equal(invoices[0]?.number, null, 'the draft sorts above the numbered invoices')

        let numbered = invoices.flatMap((invoice) =>
          invoice.number === null ? [] : [invoice.number],
        )
        assert.deepEqual(numbered, numbered.toSorted().toReversed())
      })

      it('offers every year that has invoices, newest first', async () => {
        let repository = createRepository(createSeedState(REFERENCE))
        let years = await repository.listYears()

        assert.ok(years.includes(2025))
        assert.ok(years.includes(2026))
        assert.deepEqual(years, years.toSorted().toReversed())
      })

      /* States, not statuses: what the list has to render is the tag, and "paid" is
       now one the seed has to produce through payments rather than by declaring it. */
      it('covers every visual state the list has to render', async () => {
        let repository = createRepository(createSeedState(REFERENCE))
        let invoices = [
          ...(await repository.listInvoices(2025)),
          ...(await repository.listInvoices(2026)),
        ]
        let states = new Set(invoices.map((invoice) => invoiceState(invoice, REFERENCE)))

        assert.deepEqual(
          states,
          new Set(['cancelled', 'draft', 'issued', 'overdue', 'paid', 'sent', 'undelivered']),
        )
      })

      it('includes at least one overdue invoice, with a reminder against it', async () => {
        let repository = createRepository(createSeedState(REFERENCE))
        let invoices = await repository.listInvoices(2026)

        let overdue = invoices.filter(
          (invoice) =>
            (invoice.status === 'sent' || invoice.status === 'issued') &&
            Temporal.PlainDate.compare(invoice.dueDate, REFERENCE) < 0,
        )

        assert.ok(overdue.length > 0)
        assert.ok(overdue.some((invoice) => invoice.reminders > 0))
      })

      it('includes a customer that has never been invoiced and one missing its address', async () => {
        let repository = createRepository(createSeedState(REFERENCE))
        let summaries = await repository.listCustomerSummaries(2026, REFERENCE)

        assert.ok(summaries.some((summary) => summary.lastInvoiceOn === null))
        assert.ok(summaries.some((summary) => summary.customer.street === ''))
      })

      it('lists customers in name order for the picker', async () => {
        let repository = createRepository(createSeedState(REFERENCE))
        let names = (await repository.listCustomers()).map((customer) => customer.name)

        assert.equal(new Set(names).size, names.length)
        assert.deepEqual(
          names,
          [...names].sort((left, right) => left.localeCompare(right, 'cs')),
        )
      })
    })

    /*
     * The row a person owns, written by the sign-in that has already been allowed through.
     *
     * The rule worth guarding is which key survives: Google's subject outlives the address,
     * so a rename in Workspace must land on the account that is already there. Getting it the
     * other way round is silent — the editor signs in, sees an empty account, and nothing
     * reports that a second row now exists.
     */
    describe('accounts', () => {
      let marek = {
        displayName: 'Marek Vzorový',
        email: 'marek@vednemesicnik.test',
        providerId: 'google-marek',
      }

      let eva = {
        displayName: 'Eva Vzorová',
        email: 'eva@vednemesicnik.test',
        providerId: 'google-eva',
      }

      it('creates one on the first sign-in and hands it back on the second', async () => {
        let repository = emptyRepository()

        let first = await repository.upsertGoogleAccount(marek, now())
        let second = await repository.upsertGoogleAccount(marek, now())

        assert.notEqual(first.id, '')
        assert.equal(second.id, first.id)
        assert.equal(second.email, marek.email)
      })

      it('stores the signature the person signs with, and hands it back', async () => {
        let repository = emptyRepository()
        let account = await repository.upsertGoogleAccount(marek, now())

        await repository.saveAccountSignature(account.id, {
          fileName: 'podpis.png',
          key: 'a'.repeat(64),
        })

        assert.equal((await repository.getAccount(account.id))?.signature?.key, 'a'.repeat(64))
        assert.deepEqual(
          (await repository.listAccounts()).map((entry) => entry.displayName),
          ['Marek Vzorový'],
        )
      })

      /* Signing in again brings the name and the address up to date and touches nothing the
         person put there — otherwise every morning would blank the signature. */
      it('leaves the signature alone when the same person signs in again', async () => {
        let repository = emptyRepository()
        let account = await repository.upsertGoogleAccount(marek, now())
        await repository.saveAccountSignature(account.id, {
          fileName: 'podpis.png',
          key: 'a'.repeat(64),
        })

        let again = await repository.upsertGoogleAccount(marek, now())

        assert.equal(again.signature?.key, 'a'.repeat(64))
      })

      /* The word every document this app has written carries, so an account that says nothing
         about itself issues exactly what the app issued before the choice existed. */
      it('issues under Vystavil until the person says otherwise', async () => {
        let repository = emptyRepository()
        let account = await repository.upsertGoogleAccount(marek, now())

        assert.equal(account.issuerLabel, 'Vystavil')
        assert.equal((await repository.getAccount(account.id))?.issuerLabel, 'Vystavil')
      })

      it('stores the form the person issues under, and keeps it across a sign-in', async () => {
        let repository = emptyRepository()
        let account = await repository.upsertGoogleAccount(eva, now())

        await repository.saveAccountIssuerLabel(account.id, 'Vystavila')

        assert.equal((await repository.getAccount(account.id))?.issuerLabel, 'Vystavila')
        assert.equal((await repository.upsertGoogleAccount(eva, now())).issuerLabel, 'Vystavila')
      })

      it('keeps the account when Workspace changes the address', async () => {
        let repository = emptyRepository()
        let before = await repository.upsertGoogleAccount(marek, now())

        let after = await repository.upsertGoogleAccount(
          { ...marek, email: 'marek.vzorovy@vednemesicnik.test' },
          now(),
        )

        assert.equal(after.id, before.id)
        assert.equal(after.email, 'marek.vzorovy@vednemesicnik.test')
      })

      it('writes a changed display name through', async () => {
        let repository = emptyRepository()
        await repository.upsertGoogleAccount(marek, now())

        let renamed = await repository.upsertGoogleAccount(
          { ...marek, displayName: 'Marek Vzorový ml.' },
          now(),
        )

        assert.equal(renamed.displayName, 'Marek Vzorový ml.')
      })

      /*
       * The Workspace address handed on to somebody else. The newcomer must get an account
       * of their own — inheriting one would inherit its signature and its sign-ins — and the
       * row that used to hold the address has to go, or `accounts.email UNIQUE` refuses the
       * newcomer's sign-in at every attempt.
       */
      it('gives a reassigned address to the new subject, and drops the record it left', async () => {
        let repository = emptyRepository()
        let leaving = await repository.upsertGoogleAccount(marek, now())

        let arriving = await repository.upsertGoogleAccount(
          { displayName: 'Nový Kolega', email: marek.email, providerId: 'google-novy' },
          now(),
        )

        assert.notEqual(arriving.id, leaving.id)
        assert.equal(arriving.email, marek.email)

        // The old subject is gone with its record: signing in again starts a fresh account.
        let again = await repository.upsertGoogleAccount(
          { ...marek, email: 'marek.jinde@vednemesicnik.test' },
          now(),
        )
        assert.notEqual(again.id, leaving.id)
      })

      it('gives two subjects two accounts', async () => {
        let repository = emptyRepository()

        let one = await repository.upsertGoogleAccount(marek, now())
        let other = await repository.upsertGoogleAccount(
          {
            displayName: 'Lucie Vzorová',
            email: 'lucie@vednemesicnik.test',
            providerId: 'google-lucie',
          },
          now(),
        )

        assert.notEqual(other.id, one.id)
      })
    })

    describe('settings', () => {
      it('round-trips a change', async () => {
        let repository = emptyRepository()
        let settings = await repository.getSettings()

        await repository.saveSettings({
          ...settings,
          supplier: { ...settings.supplier, name: 'Nový název' },
        })

        assert.equal((await repository.getSettings()).supplier.name, 'Nový název')
      })

      it('is not mutable through a returned object', async () => {
        let repository = emptyRepository()
        let settings = await repository.getSettings()
        settings.supplier.iban = 'CZ0000000000000000000000'

        assert.notEqual((await repository.getSettings()).supplier.iban, 'CZ0000000000000000000000')
      })

      it('round-trips the unit code list, order and all', async () => {
        // Order is part of the value: it is the order the MJ select offers, and the
        // first entry is what a new line starts with.
        let repository = emptyRepository()
        let settings = await repository.getSettings()

        await repository.saveSettings({ ...settings, units: ['hod', 'ks', 'výtisk'] })

        assert.deepEqual((await repository.getSettings()).units, ['hod', 'ks', 'výtisk'])
      })

      it('stores the code list cleaned, so two spellings cannot both be offered', async () => {
        let repository = emptyRepository()
        let settings = await repository.getSettings()

        await repository.saveSettings({ ...settings, units: [' ks ', 'Ks', '', 'hod'] })

        assert.deepEqual((await repository.getSettings()).units, ['ks', 'hod'])
      })

      it('does not let a returned code list be edited in place', async () => {
        let repository = emptyRepository()
        let settings = await repository.getSettings()
        settings.units.push('vymyšlená')

        assert.ok(!(await repository.getSettings()).units.includes('vymyšlená'))
      })
    })

    /**
     * The document keeps the association's own details as they stood when it was
     * written. Without this, re-rendering a two-year-old invoice would print today's
     * address, today's footer and today's signature — and stop matching the copy the
     * customer holds.
     */
    describe('the issuing party is frozen onto the document', () => {
      /** Moves everything printed from our side of the page. */
      async function changeEverything(repository = emptyRepository()) {
        let settings = await repository.getSettings()

        await repository.saveSettings({
          ...settings,
          invoice: {
            ...settings.invoice,
            footer: 'Nová patička.',
            qrOnInvoice: false,
            vatNote: 'Nová věta o DPH.',
          },
          supplier: { ...settings.supplier, name: 'Přejmenovaný spolek', street: 'Nová 1' },
        })

        return repository
      }

      /*
       * The order is the whole test. Settings change *between* creating and issuing,
       * so an implementation that reads them at issue — or at render — passes a test
       * that changes them afterwards, and fails this one.
       */
      it('holds the values from creation, not from issuing', async () => {
        let repository = emptyRepository()
        let created = await repository.createDraft(draft(), ISSUED_BY)

        await changeEverything(repository)
        let invoice = await repository.issueInvoice(created.id, EDITOR)

        assert.equal(invoice.issuer.supplier.name, 'Vedneměsíčník, z. s.')
        assert.equal(invoice.issuer.supplier.street, 'Ukázková 1')
        assert.equal(invoice.issuer.vatNote, 'Nejsme plátci DPH.')
        /*
         * The switch is frozen like the rest, and it is the one whose drift a customer
         * would see: the covering e-mail says the QR code is in the attachment, so a
         * document rendered before somebody turned the switch off must keep printing one.
         */
        assert.equal(invoice.issuer.qrOnInvoice, true)
      })

      /** An account with a signature on it, ready to write documents. */
      async function signedIn(
        repository: InvoiceRepository,
        person: { displayName: string; email: string; providerId: string },
        key: string,
      ) {
        let account = await repository.upsertGoogleAccount(person, now())
        await repository.saveAccountSignature(account.id, { fileName: 'podpis.png', key })

        return account
      }

      /*
       * The signature is the one part of the party settled at issue rather than at
       * creation, because a signature says a named person issued this — and until it is
       * issued, nobody has. Whoever prepared the draft need not be whoever presses the
       * button, so a draft that carried one would be signed by the wrong person exactly
       * in the case the two differ.
       */
      it('signs a document with the signature of whoever issues it, and a draft with none', async () => {
        let repository = emptyRepository()
        let hana = await signedIn(
          repository,
          {
            displayName: 'Hana Vzorová',
            email: 'hana@vednemesicnik.test',
            providerId: 'google-hana',
          },
          'c'.repeat(64),
        )
        let marek = await signedIn(
          repository,
          {
            displayName: 'Marek Vzorový',
            email: 'marek@vednemesicnik.test',
            providerId: 'google-marek',
          },
          'd'.repeat(64),
        )

        let created = await repository.createDraft(draft(), hana.displayName)
        assert.equal(created.issuer.signature, null)

        let invoice = await repository.issueInvoice(created.id, marek)

        assert.equal(invoice.issuer.signature?.key, 'd'.repeat(64))
        assert.equal(invoice.issuedBy, 'Marek Vzorový')
      })

      /*
       * The word in front of the name is settled in the same movement as the name, and for
       * the same reason: a draft prepared by one person and issued by another must not print
       * one person's grammar over the other's name.
       */
      it('stamps the word of whoever issues, over the draft it was prepared as', async () => {
        let repository = emptyRepository()
        let eva = await repository.upsertGoogleAccount(
          { displayName: 'Eva Vzorová', email: 'eva@vednemesicnik.test', providerId: 'google-eva' },
          now(),
        )
        await repository.saveAccountIssuerLabel(eva.id, 'Vystavila')

        let created = await repository.createDraft(draft(), 'Marek Vzorový')
        assert.equal(
          created.issuerLabel,
          'Vystavil',
          'a draft carries the plain form and prints none',
        )

        let invoice = await repository.issueInvoice(created.id, eva)

        assert.equal(invoice.issuedBy, 'Eva Vzorová')
        assert.equal(invoice.issuerLabel, 'Vystavila')
      })

      /* A corrective document is issued outright, by whoever is putting the original right —
         so it is signed, named and worded by that person and not by whoever wrote the one it
         corrects. */
      it('words a corrective document by whoever issues it', async () => {
        let repository = emptyRepository()
        let eva = await repository.upsertGoogleAccount(
          { displayName: 'Eva Vzorová', email: 'eva@vednemesicnik.test', providerId: 'google-eva' },
          now(),
        )
        await repository.saveAccountIssuerLabel(eva.id, 'Vystavila')
        let { invoice } = await issued(repository)

        let correction = await repository.issueCorrection(
          invoice.id,
          {
            actKey: null,
            change: -100000,
            dueDate: null,
            issueDate: REFERENCE,
            reason: 'Sleva podle dohody',
          },
          eva,
        )

        assert.equal(correction.issuedBy, 'Eva Vzorová')
        assert.equal(correction.issuerLabel, 'Vystavila')
      })

      /* The reason it is a column on the invoice rather than a lookup: a person who marries,
         or who simply corrects a choice they made in a hurry, must not restate every document
         they have ever signed. */
      it('keeps the word an issued document was written with when the account changes it', async () => {
        let repository = emptyRepository()
        let eva = await repository.upsertGoogleAccount(
          { displayName: 'Eva Vzorová', email: 'eva@vednemesicnik.test', providerId: 'google-eva' },
          now(),
        )
        await repository.saveAccountIssuerLabel(eva.id, 'Vystavila')

        let invoice = await repository.issueInvoice(
          (await repository.createDraft(draft(), eva.displayName)).id,
          eva,
        )
        assert.equal(invoice.issuerLabel, 'Vystavila')

        await repository.saveAccountIssuerLabel(eva.id, 'Vystavil')

        assert.equal((await repository.getInvoice(invoice.id))?.issuerLabel, 'Vystavila')
      })

      /** Nothing uploaded is a document with no signature, exactly as before anybody had one. */
      it('issues without a signature when the account has none', async () => {
        let repository = emptyRepository()
        let { invoice } = await issued(repository)

        assert.equal(invoice.issuer.signature, null)
      })

      /*
       * The signature is a reference rather than a value — the bytes live in `db/blobs/`
       * and the document holds their key. Taking it off Váš účet must therefore leave the
       * key on documents already issued, or the reference dangles and every past invoice
       * reprints blank. It is also why removing never deletes the file.
       */
      it('keeps the signature an issued document was written with after it is removed', async () => {
        let repository = emptyRepository()
        let hana = await signedIn(
          repository,
          {
            displayName: 'Hana Vzorová',
            email: 'hana@vednemesicnik.test',
            providerId: 'google-hana',
          },
          'b'.repeat(64),
        )

        let invoice = await repository.issueInvoice(
          (await repository.createDraft(draft(), hana.displayName)).id,
          hana,
        )
        assert.equal(invoice.issuer.signature?.key, 'b'.repeat(64))

        await repository.saveAccountSignature(hana.id, null)

        let stored = await repository.getInvoice(invoice.id)
        assert.equal(stored?.issuer.signature?.key, 'b'.repeat(64))
        assert.equal((await repository.getAccount(hana.id))?.signature, null)
      })

      /*
       * Restamping copies the association's data onto open drafts, and there is nothing
       * else on a draft to copy: what a restamped draft may not gain is a signature,
       * because it is still a draft when the button is pressed.
       */
      it('leaves a restamped draft unsigned', async () => {
        let repository = emptyRepository()
        let hana = await signedIn(
          repository,
          {
            displayName: 'Hana Vzorová',
            email: 'hana@vednemesicnik.test',
            providerId: 'google-hana',
          },
          'e'.repeat(64),
        )
        let created = await repository.createDraft(draft(), hana.displayName)

        await changeEverything(repository)
        assert.equal(await repository.restampOpenDrafts(), 1)

        let stored = await repository.getInvoice(created.id)
        assert.equal(stored?.issuer.signature, null)
        assert.equal(stored?.issuer.supplier.name, 'Přejmenovaný spolek')
      })

      it('cannot be reached through the settings object it was copied from', async () => {
        let repository = emptyRepository()
        let invoice = await repository.createDraft(draft(), ISSUED_BY)

        invoice.issuer.supplier.name = 'Přepsáno zvenčí'

        let stored = await repository.getInvoice(invoice.id)
        assert.notEqual(stored?.issuer.supplier.name, 'Přepsáno zvenčí')
      })

      it('takes a fresh copy when an invoice is duplicated, because that is new work', async () => {
        let { invoice, repository } = await issued()
        await changeEverything(repository)

        let copy = await repository.duplicateInvoice(invoice.id, ISSUED_BY)

        assert.equal(invoice.issuer.supplier.name, 'Vedneměsíčník, z. s.')
        assert.equal(copy.issuer.supplier.name, 'Přejmenovaný spolek')
      })

      it('counts the drafts that would print something stale, and only the drafts', async () => {
        let repository = emptyRepository()
        let { invoice } = await issued(repository)
        await repository.createDraft(draft(), ISSUED_BY)

        assert.equal(await repository.countStaleDrafts(), 0, 'nothing has changed yet')

        await changeEverything(repository)

        assert.equal(await repository.countStaleDrafts(), 1, 'the issued invoice does not count')
        assert.equal(invoice.status, 'issued')
      })

      it('restamps drafts on request, and never touches an issued document', async () => {
        let repository = emptyRepository()
        let { invoice } = await issued(repository)
        let openDraft = await repository.createDraft(draft(), ISSUED_BY)

        await changeEverything(repository)
        assert.equal(await repository.restampOpenDrafts(), 1)

        assert.equal(
          (await repository.getInvoice(openDraft.id))?.issuer.supplier.name,
          'Přejmenovaný spolek',
        )
        assert.equal(
          (await repository.getInvoice(openDraft.id))?.issuer.qrOnInvoice,
          false,
          'a restamped draft takes the switch as it stands now',
        )
        assert.equal(
          (await repository.getInvoice(invoice.id))?.issuer.supplier.name,
          'Vedneměsíčník, z. s.',
          'an issued document is beyond reach',
        )
        assert.equal(await repository.countStaleDrafts(), 0)
      })
    })
  })
}
