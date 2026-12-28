import type { Account, AccountId, Actor } from '../domain/account.ts'
import type { Customer, CustomerId } from '../domain/customer.ts'
import { isDeletable, summariseCustomer } from '../domain/customer.ts'
import { today } from '../domain/dates.ts'
import { allocateDocumentNumber, reconcileNumberLedger } from '../domain/invoice-number.ts'
import type { Invoice, InvoiceId, IssuingParty, Settings } from '../domain/invoice.ts'
import {
  compareByNewest,
  DEFAULT_ISSUER_LABEL,
  issuerDiffers,
  toIssuingParty,
} from '../domain/invoice.ts'
import { readUnits } from '../domain/public/units.ts'
import type { RecurrenceId, RecurrencePlan } from '../domain/recurrence.ts'
import { dueIssueDate, SCHEDULER } from '../domain/recurrence.ts'
import { createSeedState, type RepositoryState } from './fixtures.server.ts'
import { repositoryError, type InvoiceRepository } from './invoice-repository.ts'
import type { Issuing } from './invoice-transitions.ts'
import {
  applyCancel,
  applyEdit,
  applyInternalNote,
  applyDocumentVersion,
  applyRefiledDocument,
  applyIssue,
  applyPayment,
  applyPaymentRemoval,
  applyPaymentReversal,
  applyPaymentUpdate,
  applyPrinted,
  applyRefund,
  applyRecurrenceEnd,
  applyRecurrencePause,
  applyRecurrencePlanEdit,
  applyRecurrenceResume,
  applyRecurrenceRun,
  applyRecurrenceSource,
  applyReminder,
  applyReturnForCorrection,
  applyDeliveryAddress,
  applySend,
  applyUndelivered,
  applyWriteOff,
  applyWriteOffReversal,
  assertCorrectable,
  assertDeletable,
  assertIssuable,
  buildCorrection,
  buildDraft,
  buildDuplicate,
  buildRecurrencePlan,
  buildRecurringDraft,
  recurrenceOutcome,
} from './invoice-transitions.ts'

/**
 * The beta's storage: everything in memory, lost on restart.
 *
 * It exists to make the UI real without waiting for a durable store, so it takes the
 * parts of a real one seriously — number allocation is serialised, the ledger is
 * reconciled on construction, and records are copied on the way in and out so a
 * caller cannot reach in and mutate stored state by holding a reference.
 *
 * The rules of every transition live in `invoice-transitions.ts`, shared with the
 * SQLite implementation. What is left here is genuinely this store's own business:
 * where the records are kept, how ids are minted, and how the critical section round
 * number allocation is held.
 */

/**
 * Serialises async work so two overlapping requests cannot interleave between
 * reading the ledger and writing the invoice.
 *
 * Node runs one request at a time, but only between `await` points — and
 * `issueInvoice` has some. SQLite answers this with a transaction; in memory there
 * is nothing to take a lock on, so the queue is the lock.
 * (`navigator.locks` would be the platform answer, but it is browser-only.)
 */
function createMutex() {
  let tail: Promise<unknown> = Promise.resolve()

  return function runExclusive<T>(task: () => Promise<T> | T): Promise<T> {
    let result = tail.then(task, task)
    // Keep the chain alive even when a task rejects, or one failure would wedge
    // every later caller.
    tail = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }
}

function cloneIssuer(issuer: IssuingParty): IssuingParty {
  return {
    ...issuer,
    signature: issuer.signature === null ? null : { ...issuer.signature },
    supplier: { ...issuer.supplier },
  }
}

function cloneInvoice(invoice: Invoice): Invoice {
  return {
    ...invoice,
    customer: { ...invoice.customer },
    history: invoice.history.map((event) => ({ ...event })),
    issuer: cloneIssuer(invoice.issuer),
    items: invoice.items.map((item) => ({ ...item })),
    payments: invoice.payments.map((payment) => ({ ...payment })),
    // Deep enough that a caller cannot reach the stored snapshot through the copy: the
    // snapshot is the whole point of a version, so a shallow spread would hand out a
    // live reference to the one object that must never change again.
    //
    // Through `cloneInvoice` rather than `structuredClone`, which throws on Temporal
    // values — and an invoice is full of them. The recursion terminates because a
    // snapshot's own `versions` is empty: it is the render input, not the render history.
    versions: invoice.versions.map((documentVersion) => ({
      ...documentVersion,
      snapshot: cloneInvoice(documentVersion.snapshot),
    })),
  }
}

/**
 * Deep enough that nothing reachable from a returned plan is the stored one.
 *
 * `end` gets its own copy for the same reason: it is a small object, and a caller that
 * decremented the count on it would be editing the rule the scheduler reads.
 */
function clonePlan(plan: RecurrencePlan): RecurrencePlan {
  return {
    ...plan,
    end: { ...plan.end },
    items: plan.items.map((item) => ({ ...item })),
    paused: plan.paused === null ? null : { ...plan.paused },
  }
}

function cloneSettings(settings: Settings): Settings {
  return {
    invoice: { ...settings.invoice },
    signingAccountId: settings.signingAccountId,
    supplier: { ...settings.supplier },
    units: [...settings.units],
  }
}

function cloneAccount(account: Account): Account {
  return {
    ...account,
    signature: account.signature === null ? null : { ...account.signature },
  }
}

export function createInMemoryInvoiceRepository(
  initial: RepositoryState = createSeedState(),
): InvoiceRepository {
  let invoices = initial.invoices.map(cloneInvoice)
  let customers = initial.customers.map((customer) => ({ ...customer }))
  let recurrences = initial.recurrences.map(clonePlan)
  let settings = cloneSettings(initial.settings)

  // Belt and braces: whatever the seed claims, the ledger must cover every number
  // that actually exists. Only ever moves up.
  let ledger = reconcileNumberLedger(
    initial.ledger,
    invoices.flatMap((invoice) => (invoice.number === null ? [] : [invoice.number])),
  )

  /*
   * Accounts start empty in every case, seeded or not: a fixture person who never signs
   * in would be a row claiming somebody exists, and the one thing an account row means is
   * that a real sign-in happened.
   */
  let accounts: Account[] = []
  let connections = new Map<string, string>()

  let runExclusive = createMutex()
  let nextAccountId = 1
  let nextId = invoices.length + 1
  let nextCustomerId = customers.length + 1
  let nextPaymentId = invoices.reduce((count, invoice) => count + invoice.payments.length, 0) + 1
  let nextRecurrenceId = recurrences.length + 1

  function findIndex(id: InvoiceId): number {
    return invoices.findIndex((invoice) => invoice.id === id)
  }

  function findAccount(id: AccountId): Account | null {
    let account = accounts.find((candidate) => candidate.id === id)
    return account === undefined ? null : cloneAccount(account)
  }

  /**
   * What a document this account issues is stamped with: its name, the word that agrees
   * with it and its picture, read together because they are one person's answer.
   *
   * Nothing uploaded and no choice made — and an account that is not there at all — issue
   * without a picture and under the plain word.
   */
  function issuingBy(by: Actor): Issuing {
    let account = findAccount(by.id)

    return {
      actor: by.displayName,
      label: account?.issuerLabel ?? DEFAULT_ISSUER_LABEL,
      name: by.displayName,
      signature: account?.signature ?? null,
    }
  }

  /**
   * The party a draft is stamped with: the association's data, and no signature.
   *
   * A signature says a named person issued this document, and a draft has been issued by
   * nobody — whoever prepared it need not be whoever presses the button.
   */
  function draftIssuer(): IssuingParty {
    return toIssuingParty(settings, null)
  }

  /** Reads an invoice for mutation, or fails with a message the user can act on. */
  function requireInvoice(id: InvoiceId): [number, Invoice] {
    let index = findIndex(id)
    if (index === -1) throw repositoryError('Faktura neexistuje.')
    return [index, invoices[index]!]
  }

  function write(index: number, invoice: Invoice): Invoice {
    invoices[index] = invoice
    return cloneInvoice(invoice)
  }

  /** Reads, applies a transition, stores what comes back. */
  function transition(id: InvoiceId, next: (invoice: Invoice) => Invoice): Invoice {
    let [index, invoice] = requireInvoice(id)
    return write(index, next(invoice))
  }

  function insert(invoice: Invoice): Invoice {
    invoices.push(invoice)
    return cloneInvoice(invoice)
  }

  function requireCustomer(id: CustomerId): [number, Customer] {
    let index = customers.findIndex((customer) => customer.id === id)
    if (index === -1) throw repositoryError('Odběratel neexistuje.')
    return [index, customers[index]!]
  }

  function requirePlan(id: RecurrenceId): [number, RecurrencePlan] {
    let index = recurrences.findIndex((plan) => plan.id === id)
    if (index === -1) throw repositoryError('Takové opakování neexistuje.')
    return [index, recurrences[index]!]
  }

  /** The plan equivalent of `transition`: read, apply the rule, store what comes back. */
  function planTransition(
    id: RecurrenceId,
    next: (plan: RecurrencePlan) => RecurrencePlan,
  ): RecurrencePlan {
    let [index, plan] = requirePlan(id)
    let updated = next(plan)
    recurrences[index] = updated
    return clonePlan(updated)
  }

  return {
    async cancelInvoice(id, by) {
      return transition(id, (invoice) => applyCancel(invoice, by))
    },

    async createCustomer(draft, by) {
      // Both stamped at creation, so *Změněno* never reads as "never touched" on a record
      // somebody plainly typed.
      let stamp = { by, on: today() }
      let customer: Customer = {
        ...draft,
        archived: false,
        created: stamp,
        id: `c${nextCustomerId++}`,
        updated: stamp,
      }
      customers.push(customer)
      return { ...customer }
    },

    async createDraft(draft, by) {
      return insert(buildDraft(draft, by, `i${nextId++}`, draftIssuer()))
    },

    async deleteDraft(id) {
      let [index, invoice] = requireInvoice(id)
      assertDeletable(invoice)
      invoices.splice(index, 1)
    },

    async duplicateInvoice(id, by) {
      let [, invoice] = requireInvoice(id)
      // Fresh from the settings, not copied from the original: duplicating is new
      // work, which is the same reasoning the number and the dates get.
      return insert(buildDuplicate(invoice, by, `i${nextId++}`, draftIssuer()))
    },

    async getAccount(id) {
      return findAccount(id)
    },

    async getCustomer(id) {
      let index = customers.findIndex((customer) => customer.id === id)
      return index === -1 ? null : { ...customers[index]! }
    },

    async getInvoice(id) {
      let index = findIndex(id)
      return index === -1 ? null : cloneInvoice(invoices[index]!)
    },

    async getSettings() {
      return cloneSettings(settings)
    },

    async issueInvoice(id, by) {
      return runExclusive(() => {
        let [index, invoice] = requireInvoice(id)
        assertIssuable(invoice, settings)

        // The number is spent here and nowhere else. Allocating it and then failing
        // to store the invoice burns it, which is the safe direction to fail in: a
        // gap in the sequence is explainable, a duplicate number is not.
        let allocation = allocateDocumentNumber(ledger, 'invoice', invoice.issueDate.year)
        ledger = allocation.ledger

        return write(index, applyIssue(invoice, issuingBy(by), allocation.number))
      })
    },

    async issueCorrection(id, correction, by) {
      return runExclusive(() => {
        /* Ahead of the state guards, as the three acts that carry a key are: the first press
           already spent a number, so the second one is owed that document rather than a
           refusal. Searched for across the store, and against `actKey` alone, because what
           this act writes is a document of its own — the same lookup the SQLite store makes
           through `invoices_by_act_key`. */
        if (correction.actKey !== null) {
          let already = invoices.find((candidate) => candidate.actKey === correction.actKey)
          if (already !== undefined) return cloneInvoice(already)
        }

        let [, invoice] = requireInvoice(id)
        assertCorrectable(invoice, correction)

        let allocation = allocateDocumentNumber(ledger, 'correction', correction.issueDate.year)
        ledger = allocation.ledger

        return insert(
          buildCorrection(invoice, correction, issuingBy(by), `i${nextId++}`, allocation.number),
        )
      })
    },

    async listAccounts() {
      return accounts
        .map(cloneAccount)
        .sort((left, right) => left.displayName.localeCompare(right.displayName, 'cs'))
    },

    async listCustomers() {
      return customers
        .filter((customer) => !customer.archived)
        .sort((left, right) => left.name.localeCompare(right.name, 'cs'))
        .map((customer) => ({ ...customer }))
    },

    async listCustomerSummaries(year, reference) {
      let byCustomer = new Map<CustomerId, Invoice[]>()
      for (let invoice of invoices) {
        if (invoice.customerId === null) continue
        let bucket = byCustomer.get(invoice.customerId)
        if (bucket === undefined) byCustomer.set(invoice.customerId, [invoice])
        else bucket.push(invoice)
      }

      return customers
        .map((customer) =>
          summariseCustomer({ ...customer }, byCustomer.get(customer.id) ?? [], year, reference),
        )
        .sort((left, right) => {
          // Debt first, largest first — the list exists to answer "who owes us".
          if (left.outstanding !== right.outstanding) return right.outstanding - left.outstanding
          return left.customer.name.localeCompare(right.customer.name, 'cs')
        })
    },

    async listInvoices(year) {
      return invoices
        .filter((invoice) => invoice.issueDate.year === year)
        .sort(compareByNewest)
        .map(cloneInvoice)
    },

    async listInvoicesPaidBetween(from, to) {
      return invoices
        .filter((invoice) =>
          invoice.payments.some(
            (payment) =>
              Temporal.PlainDate.compare(payment.on, from) >= 0 &&
              Temporal.PlainDate.compare(payment.on, to) <= 0,
          ),
        )
        .sort(compareByNewest)
        .map(cloneInvoice)
    },

    async listCorrectionsFor(ids) {
      let wanted = new Set(ids)
      return invoices
        .filter((invoice) => invoice.corrects !== null && wanted.has(invoice.corrects.id))
        .sort(compareByNewest)
        .map(cloneInvoice)
    },

    async listInvoicesForCustomer(id) {
      return invoices
        .filter((invoice) => invoice.customerId === id)
        .sort(compareByNewest)
        .map(cloneInvoice)
    },

    async listYears() {
      let years = new Set(invoices.map((invoice) => invoice.issueDate.year))
      // The current year is always offered, even before it has any invoices —
      // otherwise the filter would have no way to reach a brand new year.
      years.add(today().year)
      return [...years].sort((left, right) => right - left)
    },

    async recordPayment(id, payment, by) {
      return transition(id, (invoice) => applyPayment(invoice, payment, by, `p${nextPaymentId++}`))
    },

    async removePayments(id, by) {
      return transition(id, (invoice) => applyPaymentReversal(invoice, by))
    },

    async updatePayment(id, paymentId, payment, by) {
      return transition(id, (invoice) => applyPaymentUpdate(invoice, paymentId, payment, by))
    },

    async removePayment(id, paymentId, by) {
      return transition(id, (invoice) => applyPaymentRemoval(invoice, paymentId, by))
    },

    async recordReminder(id, reminded, by) {
      return transition(id, (invoice) => applyReminder(invoice, reminded, by))
    },

    async recordDocumentVersion(id, draft, by) {
      // Under the mutex for the same reason issuing is: two renders racing decide the
      // next version number from the same starting point and both come out as 2.
      return runExclusive(() =>
        transition(id, (invoice) => applyDocumentVersion(invoice, draft, by)),
      )
    },

    async refileDocument(id, draft, by) {
      // Same race, same guard: this allocates a version number too.
      return runExclusive(() =>
        transition(id, (invoice) => applyRefiledDocument(invoice, draft, by)),
      )
    },

    async changeDeliveryAddress(id, address, by) {
      return transition(id, (invoice) => applyDeliveryAddress(invoice, address, by))
    },

    async recordUndelivered(id, bounce) {
      return transition(id, (invoice) => applyUndelivered(invoice, bounce))
    },

    async recordPrinted(id, on) {
      return transition(id, (invoice) => applyPrinted(invoice, on))
    },

    async recordSent(id, sent, by) {
      return transition(id, (invoice) => applySend(invoice, sent, by))
    },

    async getRecurrencePlan(id) {
      let plan = recurrences.find((candidate) => candidate.id === id)
      return plan === undefined ? null : clonePlan(plan)
    },

    async listCustomerRecurrencePlans(id) {
      return recurrences
        .filter((plan) => plan.customerId === id)
        .map(clonePlan)
        .sort((left, right) => left.name.localeCompare(right.name, 'cs'))
    },

    async listRecurrencePlans() {
      let names = new Map(customers.map((customer) => [customer.id, customer.name]))

      return recurrences
        .map(clonePlan)
        .sort((left, right) =>
          (names.get(left.customerId) ?? '').localeCompare(names.get(right.customerId) ?? '', 'cs'),
        )
    },

    async createRecurrencePlan(id, draft) {
      let [, customer] = requireCustomer(id)
      let plan = buildRecurrencePlan(customer.id, `r${nextRecurrenceId++}`, draft)
      recurrences.push(plan)
      return clonePlan(plan)
    },

    async updateRecurrencePlan(id, draft) {
      return planTransition(id, (plan) => applyRecurrencePlanEdit(plan, draft))
    },

    async deleteCustomer(id) {
      let [index, customer] = requireCustomer(id)

      let billed = invoices.filter((invoice) => invoice.customerId === customer.id).length
      let ruled = recurrences.filter((plan) => plan.customerId === customer.id).length
      if (!isDeletable(billed, ruled)) {
        throw repositoryError(
          'Odběratel má faktury nebo pravidla — smazat nejde, ale můžete ho archivovat.',
        )
      }

      customers.splice(index, 1)
    },

    async deleteRecurrencePlan(id) {
      let [index, plan] = requirePlan(id)
      if (plan.issued > 0) {
        throw repositoryError(
          'Opakování už vystavilo faktury — smazat nejde, ale můžete ho ukončit.',
        )
      }
      recurrences.splice(index, 1)
    },

    async pauseRecurrence(id, by) {
      return planTransition(id, (plan) => applyRecurrencePause(plan, by))
    },

    async resumeRecurrence(id) {
      return planTransition(id, applyRecurrenceResume)
    },

    async endRecurrence(id, by) {
      return planTransition(id, (plan) => applyRecurrenceEnd(plan, by))
    },

    async runDueRecurrences(on) {
      // Under the mutex because the issued outcome spends numbers, exactly as
      // `issueInvoice` does — and a tick can spend several in one pass.
      return runExclusive(() => {
        let created: Invoice[] = []
        /* Za spolek podepisuje, read once for the whole tick: the appointment cannot change
           halfway through a pass, and every invoice in it is written by the same nobody. */
        let signer =
          settings.signingAccountId === null ? null : findAccount(settings.signingAccountId)
        /* Nobody appointed is nobody named: the document prints no signature strip at all
           rather than our word for a machine (`Doklad 6e`). The tick issues anyway — an
           unsigned invoice is the lesser failure — and the history keeps `SCHEDULER`. */
        let issuedBy = signer?.displayName ?? ''

        for (let [index, plan] of recurrences.entries()) {
          let dueOn = dueIssueDate(plan, on)
          if (dueOn === null) continue

          let customer = customers.find((candidate) => candidate.id === plan.customerId)
          // An archived customer is one the association has stopped dealing with, and
          // the design's own words for the state are that they "drop out of the pickers".
          // Writing them an invoice anyway would be the app disagreeing with itself.
          if (customer === undefined || customer.archived) continue

          let invoice = applyRecurrenceSource(
            buildDraft(
              buildRecurringDraft(plan, customer, dueOn, settings),
              SCHEDULER,
              `i${nextId++}`,
              draftIssuer(),
            ),
            plan,
          )

          if (recurrenceOutcome(plan, customer) === 'issued') {
            let allocation = allocateDocumentNumber(ledger, 'invoice', dueOn.year)
            ledger = allocation.ledger
            invoice = applyIssue(
              invoice,
              {
                actor: SCHEDULER,
                label: signer?.issuerLabel ?? DEFAULT_ISSUER_LABEL,
                name: issuedBy,
                signature: signer?.signature ?? null,
              },
              allocation.number,
            )
          }

          invoices.push(invoice)
          // Stamped even when the plan left a draft: the day has been dealt with, and a
          // tick tomorrow must not write a second invoice for it.
          recurrences[index] = applyRecurrenceRun(plan, dueOn)
          created.push(cloneInvoice(invoice))
        }

        return created
      })
    },

    async countStaleDrafts() {
      return invoices.filter(
        (invoice) => invoice.status === 'draft' && issuerDiffers(invoice.issuer, settings),
      ).length
    },

    async restampOpenDrafts() {
      let stamped = 0

      invoices = invoices.map((invoice) => {
        if (invoice.status !== 'draft' || !issuerDiffers(invoice.issuer, settings)) return invoice

        stamped += 1
        return { ...invoice, issuer: draftIssuer() }
      })

      return stamped
    },

    async writeOff(id, writeOff, by) {
      return transition(id, (invoice) => applyWriteOff(invoice, writeOff, by))
    },

    async reverseWriteOff(id, by) {
      return transition(id, (invoice) => applyWriteOffReversal(invoice, by))
    },

    async recordRefund(id, refund, by) {
      return transition(id, (invoice) => applyRefund(invoice, refund, by))
    },

    async returnForCorrection(id, returned, by) {
      return transition(id, (invoice) => applyReturnForCorrection(invoice, returned, by))
    },

    async saveAccountIssuerLabel(id, issuerLabel) {
      accounts = accounts.map((account) =>
        account.id === id ? { ...account, issuerLabel } : account,
      )
    },

    async saveAccountSignature(id, signature) {
      accounts = accounts.map((account) =>
        account.id === id ? { ...account, signature } : account,
      )
    },

    async saveSettings(next) {
      // Cleaned on the way in, exactly as the SQLite store does it — a list with "ks"
      // and "Ks" in it would offer the same unit twice, and which store you happened
      // to be running must not decide that.
      settings = cloneSettings({ ...next, units: readUnits(next.units) })
      return cloneSettings(settings)
    },

    async setCustomerArchived(id, archived, by) {
      let [index, customer] = requireCustomer(id)
      let updated = { ...customer, archived }
      customers[index] = updated

      // Archiving switches every standing order off with the customer; restoring leaves
      // them off, because turning one back on is somebody's decision to make.
      if (archived) {
        recurrences = recurrences.map((plan) =>
          plan.customerId === id ? applyRecurrencePause(plan, by) : plan,
        )
      }

      return { ...updated }
    },

    async setInternalNote(id, note, by) {
      return transition(id, (invoice) => applyInternalNote(invoice, note, by))
    },

    async updateCustomer(id, draft, by) {
      let [index, customer] = requireCustomer(id)
      let updated: Customer = {
        ...draft,
        archived: customer.archived,
        // Kept, not restamped: who created the record is a fact about the past.
        created: customer.created,
        id: customer.id,
        updated: { by, on: today() },
      }
      customers[index] = updated
      return { ...updated }
    },

    async updateInvoice(id, draft, by) {
      return transition(id, (invoice) => applyEdit(invoice, draft, by))
    },

    async upsertGoogleAccount(profile) {
      /* The subject decides and nothing else does — see the SQLite half for why an address
         is not a second way to reach an account. */
      let id = connections.get(profile.providerId) ?? `a${nextAccountId++}`

      /* And whoever else held this address does not hold it any more, so their record goes
         with their sign-ins — the SQLite half says why, and does it with a foreign key. */
      for (let stale of accounts.filter(
        (existing) => existing.email === profile.email && existing.id !== id,
      )) {
        accounts = accounts.filter((existing) => existing.id !== stale.id)
        for (let [subject, owner] of connections) {
          if (owner === stale.id) connections.delete(subject)
        }
      }

      let index = accounts.findIndex((existing) => existing.id === id)
      // What the person put there stays with the account: signing in again brings the
      // name and the address up to date, and touches neither the signature nor the label.
      let account: Account = {
        displayName: profile.displayName,
        email: profile.email,
        id,
        issuerLabel: index === -1 ? DEFAULT_ISSUER_LABEL : accounts[index]!.issuerLabel,
        signature: index === -1 ? null : accounts[index]!.signature,
      }

      if (index === -1) accounts.push(account)
      else accounts[index] = account

      connections.set(profile.providerId, id)

      return cloneAccount(account)
    },
  }
}
