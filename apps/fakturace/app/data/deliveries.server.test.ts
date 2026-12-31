import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { editMode, invoiceState } from '../domain/invoice.ts'
import type { TestRepository } from './test-repository.server.ts'
import { isRepositoryError } from './invoice-repository.ts'
import { AUTHOR, draft, EDITOR, emptyRepository, issued, REFERENCE } from './test-data.server.ts'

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
    let repository = await emptyRepository()
    let created = await repository.createDraft(draft(), EDITOR)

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
      AUTHOR,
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
      AUTHOR,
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
      AUTHOR,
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
      AUTHOR,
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
      AUTHOR,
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
    let at = Temporal.Instant.from('2026-08-02T09:14+02:00')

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

  /* 2:30 comes twice that night, an hour apart. */
  it('keeps the moment of an hour that passes twice in October', async () => {
    let { invoice, repository } = await issued()
    let at = Temporal.Instant.from('2026-10-25T02:30+01:00')

    await repository.recordUndelivered(invoice.id, { at, reason: 'adresa neexistuje' })

    let reread = await repository.getInvoice(invoice.id)
    assert.equal(reread?.undelivered?.at.toString(), '2026-10-25T01:30:00Z')
  })

  /* Sweeping the same mailbox again returns the same failure — not news. */
  it('absorbs a repeat of the same failure', async () => {
    let { invoice, repository } = await issued()
    let first = Temporal.Instant.from('2026-08-02T09:14+02:00')

    await repository.recordUndelivered(invoice.id, { at: first, reason: 'adresa neexistuje' })
    let again = await repository.recordUndelivered(invoice.id, {
      at: Temporal.Instant.from('2026-08-02T09:29+02:00'),
      reason: 'plná schránka',
    })

    assert.equal(again.undelivered?.at.toString(), first.toString())
  })

  /* A send that works is the answer to a bounce, so the tag comes off with it. */
  it('clears the failure when the invoice goes out again', async () => {
    let { invoice, repository } = await issued()
    await repository.recordUndelivered(invoice.id, {
      at: Temporal.Instant.from('2026-08-02T09:14+02:00'),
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
      AUTHOR,
    )

    assert.equal(resent.undelivered, null)
  })

  it('refuses to send a draft', async () => {
    let repository = await emptyRepository()
    let created = await repository.createDraft(draft(), EDITOR)

    await assert.rejects(
      () =>
        repository.recordSent(
          created.id,
          { isByHand: false, on: REFERENCE, to: '', versionNumber: null, via: 'email' },
          AUTHOR,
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
      AUTHOR,
    )

    let sent = await repository.recordSent(
      invoice.id,
      { isByHand: true, on: REFERENCE, to: '', versionNumber: null, via: 'in-person' },
      AUTHOR,
    )

    // The status never said "paid" and still does not — the money is what says so.
    assert.equal(sent.status, 'sent')
    assert.equal(invoiceState(sent, REFERENCE), 'paid')
  })
})

describe('returnForCorrection', () => {
  let returned = { actKey: null, on: REFERENCE, reason: 'Chybí číslo projektu' }

  async function sent(given?: TestRepository) {
    let repository = given ?? (await emptyRepository())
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
        AUTHOR,
      ),
      repository,
    }
  }

  /* The second press would move the date and the reason the covering e-mail is
     built from, and add a second *vráceno k opravě* to the trail. */
  it('keeps the first press when the same confirmation arrives again', async () => {
    let { invoice, repository } = await sent()
    let pressed = { actKey: 'press-1', on: REFERENCE, reason: 'Chybí číslo projektu' }

    await repository.returnForCorrection(invoice.id, pressed, AUTHOR)
    let again = await repository.returnForCorrection(
      invoice.id,
      { ...pressed, on: REFERENCE.add({ days: 4 }), reason: 'Špatná adresa' },
      AUTHOR,
    )

    assert.equal(again.returnedForCorrection?.on.toString(), REFERENCE.toString())
    assert.equal(again.returnedForCorrection?.reason, 'Chybí číslo projektu')
    assert.equal(
      again.history.filter((event) => event.kind === 'returned').length,
      1,
      'the trail says it came back twice',
    )
  })

  it('refuses another return and keeps the first one', async () => {
    let { invoice, repository } = await sent()
    await repository.returnForCorrection(invoice.id, returned, AUTHOR)

    await assert.rejects(
      () =>
        repository.returnForCorrection(
          invoice.id,
          { ...returned, reason: 'Špatná adresa' },
          AUTHOR,
        ),
      isRepositoryError,
    )
    let stored = await repository.getInvoice(invoice.id)
    assert.equal(stored?.returnedForCorrection?.reason, returned.reason)
  })

  /* The whole point: a sent invoice is locked, and this is the one door into it. */
  it('unlocks a sent invoice for editing', async () => {
    let { invoice, repository } = await sent()

    assert.equal(editMode(invoice), 'locked')

    let back = await repository.returnForCorrection(invoice.id, returned, AUTHOR)

    assert.equal(editMode(back), 'recorded')
    assert.equal(invoiceState(back, REFERENCE), 'correcting')
    assert.equal(back.history.at(-1)?.detail, 'Chybí číslo projektu')
  })

  /* Amber over red: what this row needs is a correction, not a reminder. */
  it('outranks being overdue', async () => {
    let { invoice, repository } = await sent()
    let afterDue = invoice.dueDate.add({ days: 30 })

    let back = await repository.returnForCorrection(invoice.id, returned, AUTHOR)
    assert.equal(invoiceState(back, afterDue), 'correcting')
  })

  it('clears when the corrected invoice goes out again', async () => {
    let { invoice, repository } = await sent()
    await repository.returnForCorrection(invoice.id, returned, AUTHOR)

    let resent = await repository.recordSent(
      invoice.id,
      {
        isByHand: false,
        on: REFERENCE,
        to: 'ucetni@external.test',
        versionNumber: null,
        via: 'email',
      },
      AUTHOR,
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
    await repository.returnForCorrection(invoice.id, returned, AUTHOR)

    let corrected = await repository.updateInvoice(
      invoice.id,
      draft({ note: 'Doplněno číslo projektu' }),
      AUTHOR,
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
      () => repository.updateInvoice(invoice.id, draft({ note: 'Nelze' }), AUTHOR),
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
      AUTHOR,
    )

    await assert.rejects(
      () => repository.returnForCorrection(invoice.id, returned, AUTHOR),
      isRepositoryError,
    )
  })

  it('refuses an invoice that was never sent, and an empty reason', async () => {
    let { invoice, repository } = await issued()
    await assert.rejects(
      () => repository.returnForCorrection(invoice.id, returned, AUTHOR),
      isRepositoryError,
    )

    let other = await sent(repository)
    await assert.rejects(
      () => repository.returnForCorrection(other.invoice.id, { ...returned, reason: '' }, AUTHOR),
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
      AUTHOR,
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
      AUTHOR,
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
      AUTHOR,
    )

    let reminded = await repository.recordReminder(
      invoice.id,
      { isByHand: false, on: REFERENCE, to: 'ucetni@external.test', via: 'email' },
      AUTHOR,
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
      AUTHOR,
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
      AUTHOR,
    )

    await assert.rejects(
      () =>
        repository.recordReminder(
          invoice.id,
          { isByHand: false, on: REFERENCE, to: '', via: 'email' },
          AUTHOR,
        ),
      isRepositoryError,
    )
  })
})
