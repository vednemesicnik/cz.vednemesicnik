import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { SCHEDULER } from '../domain/recurrence.ts'
import {
  AUGUST,
  AUTHOR,
  customer,
  emptyRepository,
  plan,
  planned,
  REFERENCE,
} from './test-data.server.ts'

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
  it('issues under the person named to sign for the association', async () => {
    let { repository, signatures } = await planned()
    let hana = await repository.recordSignIn(
      'hana@vednemesicnik.test',
      'Hana Vzorová',
      Temporal.Now.instant(),
    )
    let key = await signatures.store(new Uint8Array([1, 2, 3]))
    await repository.savePersonSignature(hana.id, { fileName: 'podpis.png', key })
    await repository.savePersonIssuerLabel(hana.id, 'Vystavila')
    await repository.saveSettings({
      ...(await repository.getSettings()),
      signingPersonId: hana.id,
    })

    let [invoice] = await repository.runDueRecurrences(AUGUST, {
      signer: { personId: hana.id, standing: 'member' },
    })

    assert.equal(invoice?.issuedBy, 'Hana Vzorová')
    assert.equal(invoice?.issuer.signature?.key, key)
    assert.equal(
      invoice?.issuerLabel,
      'Vystavila',
      'the word comes from the same person as the name it stands in front of',
    )
    assert.deepEqual(
      invoice?.history.find((event) => event.kind === 'issued')?.by,
      SCHEDULER,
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
    assert.deepEqual(
      invoice?.history.find((event) => event.kind === 'issued')?.by,
      SCHEDULER,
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
    await repository.updateCustomer(saved.id, customer({ street: 'Nová 9' }), AUTHOR)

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

    assert.deepEqual(await repository.runDueRecurrences(Temporal.PlainDate.from('2026-09-01')), [])
  })

  it('leaves an archived customer alone', async () => {
    let { customer: saved, repository } = await planned()
    await repository.setCustomerArchived(saved.id, true, AUTHOR)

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

    await repository.setCustomerArchived(saved.id, true, AUTHOR)

    let plan = await repository.getRecurrencePlan(created.id)
    assert.deepEqual(plan?.paused?.by, AUTHOR)
  })

  it('does not start the plan again when the customer comes back from the archive', async () => {
    let { customer: saved, plan: created, repository } = await planned()
    await repository.setCustomerArchived(saved.id, true, AUTHOR)

    await repository.setCustomerArchived(saved.id, false, AUTHOR)

    assert.notEqual((await repository.getRecurrencePlan(created.id))?.paused, null)
    assert.deepEqual(await repository.runDueRecurrences(AUGUST), [])
  })

  /* Archiving a customer who never had a standing order is not an error. */
  it('archives a customer with no plan without complaining', async () => {
    let repository = await emptyRepository()
    let saved = await repository.createCustomer(customer(), AUTHOR)

    await repository.setCustomerArchived(saved.id, true, AUTHOR)

    assert.deepEqual(await repository.listCustomerRecurrencePlans(saved.id), [])
  })

  it('spends a different number for every plan due on the same day', async () => {
    let { repository } = await planned()
    let other = await repository.createCustomer(customer({ name: 'ZŠ Příklad 6' }), AUTHOR)
    await repository.createRecurrencePlan(other.id, plan(), AUTHOR)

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
