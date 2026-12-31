import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedSettings } from '../data/fixtures.server.ts'
import type { DocumentVersion } from '../domain/document-version.ts'
import type { Invoice, InvoiceDelivery, InvoiceState } from '../domain/invoice.ts'
import { previewInvoice, toIssuingParty } from '../domain/invoice.ts'
import {
  invoiceActions,
  issueVariantRows,
  offersRemember,
  paymentQuestionHref,
  readIssueLanding,
} from './invoice-actions.ts'

/**
 * The design's mapping table (12c), as a test.
 *
 * Every row of it says two things: which action the state promotes to a button, and
 * what disappears from the menu. Both are easy to break by editing one branch of
 * `partsFor` and forgetting its neighbour, and neither shows up in a typecheck.
 */

const REFERENCE = Temporal.PlainDate.from('2026-07-28')

/** The seed settings, frozen — no test here cares which values, only that they stick. */
const ISSUER = toIssuingParty(createSeedSettings(), null)

/**
 * A filed document, which is what "Stáhnout PDF" hangs on.
 *
 * Only `fileId` and `version` are read anywhere near the menu, and the fixtures file
 * nothing — `previewInvoice` leaves `versions` empty because a version exists only once
 * something really wrote a file on Drive.
 */
const A_VERSION = { fileId: 'drive-1', versionNumber: 1 } as DocumentVersion

/**
 * An invoice in the given *state*, which is what the menu is derived from.
 *
 * Paying no longer moves the status, so the settled states are built the way they
 * actually occur: a sent invoice with money against it.
 */
function anInvoice(state: InvoiceState, overrides: Partial<Invoice> = {}): Invoice {
  let base = previewInvoice(
    {
      customer: {
        city: '',
        identificationNumber: '',
        name: 'Příkladná s. r. o.',
        street: '',
        taxNumber: '',
        zip: '',
      },
      customerId: null,
      deliveryEmail: '',
      dueDate: REFERENCE.add({ days: 14 }),
      issueDate: REFERENCE,
      items: [
        {
          description: 'Práce',
          position: 1,
          quantity: 1,
          total: 100000,
          unit: 'ks',
          unitPrice: 100000,
        },
      ],
      note: '',
      orderNumber: '',
      delivery: 'email' as const,
      payment: 'bank' as const,
      rounding: 'none' as const,
    },
    'Editor',
    ISSUER,
    state === 'draft' ? null : '20260009',
  )

  let payment = (amount: number) => [
    {
      actKey: null,
      amount,
      confirmed: true,
      id: 'p1',
      method: 'bank' as const,
      note: '',
      on: REFERENCE,
    },
  ]

  if (state === 'paid')
    return { ...base, payments: payment(base.total), status: 'sent', ...overrides }
  if (state === 'partial') {
    return { ...base, payments: payment(base.total - 1000), status: 'sent', ...overrides }
  }
  if (state === 'overpaid') {
    return { ...base, payments: payment(base.total + 1000), status: 'sent', ...overrides }
  }

  // 'overdue' is a sent invoice past its due date; the tests pass a later reference
  // date rather than a status, so it maps straight through.
  if (state === 'uncollectible') {
    return {
      ...base,
      status: 'sent',
      writeOff: { actKey: null, on: REFERENCE, reason: 'Odběratel v likvidaci' },
      ...overrides,
    }
  }

  if (state === 'correcting') {
    return {
      ...base,
      returnedForCorrection: { actKey: null, on: REFERENCE, reason: 'Chybí číslo projektu' },
      status: 'sent',
      ...overrides,
    }
  }

  // A correction is issued outright and carries its own series.
  if (state === 'correction') {
    return {
      ...base,
      corrects: { id: 'i1', number: '20260008' },
      series: 'correction',
      status: 'issued',
      total: -base.total,
      ...overrides,
    }
  }

  // Neither of these is a status: both are derived, and both sit on a sent invoice.
  let status = state === 'overdue' || state === 'undelivered' ? 'sent' : state
  return { ...base, status, ...overrides }
}

/** Every label in the menu, flattened out of its groups. */
function labels(invoice: Invoice, surface: 'detail' | 'list' = 'list'): string[] {
  return invoiceActions(invoice, REFERENCE, surface)
    .menu.flat()
    .map((action) => action.label)
}

describe('the primary action each state asks for', () => {
  let expected: [InvoiceState, string | null][] = [
    /* Plainly, because this table asks the **list** surface: `Seznam faktur 3a` draws a bare
       *Vystavit* on the row. The composed act belongs to the doklad, the preview and the form,
       and has its own describe below. */
    ['draft', 'Vystavit'],
    ['issued', 'Odeslat e‑mailem'],
    ['sent', 'Označit jako zaplacenou'],
    ['paid', null],
    ['cancelled', null],
    /* `7f`: *"primární tlačítko nese krok dopředu"*, and a written-off receivable has
       none — the way back is a payment, which returns the write-off on its own. */
    ['uncollectible', null],
  ]

  for (let [status, label] of expected) {
    it(`${status} → ${label ?? 'nothing'}`, () => {
      assert.equal(invoiceActions(anInvoice(status), REFERENCE).primary?.label ?? null, label)
    })
  }

  /* `7d`: *„Odeslat e‑mailem / Vytisknout — podle doručení"*, and never *Předáno*, which is the
     band's act (`5d`). E-mail stays in the menu for the paper invoice. */
  it('issued on paper → Vytisknout, printed or not, with e-mail left in the menu', () => {
    for (let printedOn of [null, REFERENCE]) {
      let actions = invoiceActions(
        anInvoice('issued', { delivery: 'print', printedOn }),
        REFERENCE,
        'detail',
      )

      assert.equal(actions.primary?.label, 'Vytisknout')
      assert.match(actions.primary?.href ?? '', /\/preview\?print=1$/)
      assert.ok(actions.menu.flat().some((action) => action.label === 'Odeslat e‑mailem'))
      assert.ok(!actions.menu.flat().some((action) => action.label === 'Předáno'))
    }
  })

  it('overdue → Poslat upomínku, whatever it was before', () => {
    let overdue = anInvoice('sent', { dueDate: REFERENCE.subtract({ days: 12 }) })

    assert.equal(invoiceActions(overdue, REFERENCE).primary?.label, 'Poslat upomínku')
  })
})

describe('the menu is the whole menu, minus what is already on screen', () => {
  /* The promoted action is a button beside the menu; a second copy inside it would
     be the same thing offered twice. */
  it('never repeats the primary action', () => {
    for (let status of ['draft', 'issued', 'sent', 'paid', 'cancelled'] as InvoiceState[]) {
      let invoice = anInvoice(status)
      let { primary } = invoiceActions(invoice, REFERENCE)
      if (primary === null) continue

      assert.ok(!labels(invoice).includes(primary.label), `${status} repeats ${primary.label}`)
    }
  })

  it('drops "Otevřít doklad" on the document\'s own page and keeps it in the list', () => {
    let invoice = anInvoice('sent')

    assert.ok(labels(invoice, 'list').includes('Otevřít doklad'))
    assert.ok(!labels(invoice, 'detail').includes('Otevřít doklad'))
  })

  /*
   * `7d`: the item is in the menu *"jen tam, kde uložená verze dokladu existuje"*. It
   * hands over a file rather than drawing one, so the state it turns on is whether
   * anything was ever filed — not which status the invoice carries.
   */
  it('offers the PDF in every state that has a filed document', () => {
    for (let status of ['issued', 'sent', 'paid', 'cancelled'] as InvoiceState[]) {
      assert.ok(
        labels(anInvoice(status, { versions: [A_VERSION] })).includes('Stáhnout PDF'),
        status,
      )
    }
  })

  /* A draft never has one, and an invoice whose render failed at issuing is genuinely
     issued with nothing to download. */
  it('offers no PDF where nothing was filed, the draft included', () => {
    for (let status of ['draft', 'issued', 'sent', 'paid', 'cancelled'] as InvoiceState[]) {
      assert.ok(!labels(anInvoice(status)).includes('Stáhnout PDF'), status)
    }
  })
})

describe('what disappears rather than greying out', () => {
  it('offers nothing to re-send or chase before the invoice has gone out', () => {
    for (let status of ['draft', 'issued'] as InvoiceState[]) {
      let menu = labels(anInvoice(status))

      assert.ok(!menu.includes('Odeslat znovu'), status)
      assert.ok(!menu.includes('Poslat upomínku'), status)
    }
  })

  /* `7h`: only the reminder goes. *Stornovat…* stays, and its card says why it cannot pass yet. */
  it('drops the reminder once it is paid, and keeps the cancellation', () => {
    for (let state of ['paid', 'overpaid'] as InvoiceState[]) {
      let menu = labels(anInvoice(state))

      assert.ok(!menu.includes('Poslat upomínku'), state)
      assert.ok(menu.includes('Stornovat…'), state)
      assert.ok(menu.includes('Vrátit mezi nezaplacené'), state)
    }
  })

  it('sets what cannot be taken back apart, last', () => {
    for (let state of ['draft', 'issued', 'sent', 'overdue', 'paid'] as const) {
      let last = invoiceActions(anInvoice(state), REFERENCE).menu.at(-1) ?? []
      assert.deepEqual(
        last.map((action) => action.label),
        [state === 'draft' ? 'Smazat koncept…' : 'Stornovat…'],
        state,
      )
    }
  })

  /* The write-off is undone from the menu, not from a button: `7f` keeps the primary for a
     step forward, and putting a receivable back is a correction of a mistake. */
  it('keeps the way out of a write-off, in the menu and first', () => {
    let menu = labels(anInvoice('uncollectible'), 'detail')

    assert.equal(menu[0], 'Vrátit odpis', 'the act of the state is not at the top of its menu')
    assert.ok(menu.includes('Zapsat platbu'), 'money that came anyway has nowhere to go')
    assert.ok(!menu.includes('Poslat upomínku'), 'a written-off receivable is still chased')
  })

  it('leaves a cancelled invoice only its file and a fresh start', () => {
    assert.deepEqual(labels(anInvoice('cancelled', { versions: [A_VERSION] }), 'detail'), [
      'Stáhnout PDF',
      'Duplikovat jako nový koncept',
    ])
  })

  /* Editing stops being possible the moment the customer holds a copy. */
  it('offers "Upravit" until the invoice is sent, and not after', () => {
    assert.ok(labels(anInvoice('issued')).includes('Upravit'))
    assert.ok(!labels(anInvoice('sent')).includes('Upravit'))
  })
})

/*
 * `7h` and `7d`: a payment is corrected from its own row in the totals, and the menu is a second
 * door only where the item can say which payment it means — there is exactly one.
 */
describe('the way to one payment', () => {
  /** The same invoice, with its money arriving in two instalments rather than one. */
  function inTwo(state: 'overpaid' | 'paid' | 'partial'): Invoice {
    let invoice = anInvoice(state)
    let [whole] = invoice.payments
    assert.ok(whole !== undefined)

    return {
      ...invoice,
      payments: [
        { ...whole, amount: 500, id: 'p1' },
        { ...whole, amount: whole.amount - 500, id: 'p2' },
      ],
    }
  }

  it('stands first in the doklad’s group where the invoice has one payment', () => {
    for (let state of ['paid', 'overpaid', 'partial'] as const) {
      let invoice = anInvoice(state)
      let { menu } = invoiceActions(invoice, REFERENCE, 'detail')
      let group = menu.find((actions) =>
        actions.some((action) => action.label === 'Upravit platbu…'),
      )

      assert.equal(group?.[0]?.label, 'Upravit platbu…', state)
      assert.equal(group?.[0]?.href, `/invoices/issued/${invoice.id}/payments/p1/edit`, state)
      assert.equal(group?.[0]?.asksFirst, true, state)
    }
  })

  it('goes from the menu once there are two, and the rows are the way in', () => {
    for (let state of ['paid', 'overpaid', 'partial'] as const) {
      assert.ok(!labels(inTwo(state), 'detail').includes('Upravit platbu…'), state)
    }
  })

  it('is not offered from a row, where no payment is shown', () => {
    assert.ok(!labels(anInvoice('paid'), 'list').includes('Upravit platbu…'))
  })

  it('leads each payment of a settled or part-paid invoice to its own card', () => {
    let invoice = inTwo('partial')
    let [first, second] = invoice.payments

    assert.equal(
      paymentQuestionHref(invoice, first!, REFERENCE),
      `/invoices/issued/${invoice.id}/payments/p1/edit`,
    )
    assert.equal(
      paymentQuestionHref(invoice, second!, REFERENCE),
      `/invoices/issued/${invoice.id}/payments/p2/edit`,
    )
  })

  it('offers no way to a payment on a written-off invoice', () => {
    let invoice = anInvoice('uncollectible', { payments: anInvoice('partial').payments })
    let [payment] = invoice.payments

    assert.equal(paymentQuestionHref(invoice, payment!, REFERENCE), null)
    assert.ok(!labels(invoice, 'detail').includes('Upravit platbu…'))
  })

  /* `7h`, 14 Aug 2026: a paid invoice is sent again as a matter of course. */
  it('sends a paid invoice again', () => {
    assert.ok(labels(anInvoice('paid'), 'detail').includes('Odeslat znovu'))
    assert.ok(labels(anInvoice('overpaid'), 'detail').includes('Odeslat znovu'))
  })
})

/*
 * `7j`'s three items, one case per item, because each of them is there or gone for a reason of
 * its own — a single `deepEqual` would prove the list and lose every one of those reasons.
 *
 * `7d`'s row is the same decision in one line: *„Vše kromě Stáhnout PDF, odeslání a storna"*.
 */
describe('the corrective document keeps three items and loses the rest', () => {
  /** A corrective document as it stands the moment it exists: filed, and never sent. */
  function aCorrection(overrides: Partial<Invoice> = {}): Invoice {
    return anInvoice('correction', { versions: [A_VERSION], ...overrides })
  }

  it('offers exactly the three, and in the menu’s own order', () => {
    assert.deepEqual(labels(aCorrection(), 'detail'), [
      'Odeslat e‑mailem',
      'Stáhnout PDF',
      'Stornovat…',
    ])
  })

  /*
   * The one that was missing altogether. `7i` counts on the checkbox at issuing, and a document
   * deliverable only in the second of its own creation is a dead end — a customer who has to be
   * given the dobropis cannot be.
   */
  it('can be sent, and says "Odeslat znovu" once it has gone', () => {
    assert.ok(labels(aCorrection()).includes('Odeslat e‑mailem'))

    let gone = labels(aCorrection({ sentOn: REFERENCE, sentVia: 'email' }))
    assert.ok(
      gone.includes('Odeslat znovu'),
      'a corrective document that went out offers no re-send',
    )
    assert.ok(!gone.includes('Odeslat e‑mailem'), 'both labels for one act are in the menu at once')
  })

  /* *„kopie mínusového dokladu není koncept faktury"* — a duplicate would come out as a fresh
     invoice with negative lines, bound to nothing. */
  it('cannot be duplicated', () => {
    assert.ok(!labels(aCorrection()).includes('Duplikovat jako nový koncept'))
  })

  /* The internal note belongs to the receivable, and the invoice is what carries that — so
     neither the item nor the head's row stands here. */
  it('keeps no internal note, and says so to the head', () => {
    let all = invoiceActions(aCorrection(), REFERENCE, 'detail')

    assert.equal(all.internalNote, false)
    assert.ok(!all.menu.flat().some((action) => action.label.endsWith('interní poznámku')))
  })

  /* Against the literal reading of `7d` and with `7j`: without it a dobropis issued by mistake
     stands for ever, and the invoice's *vrátit* stands with it. */
  it('can be cancelled, which is its only way out', () => {
    assert.ok(labels(aCorrection()).includes('Stornovat…'))
  })

  /*
   * `7d`: *„primární akcí je Označit vrácení, dokud vrácení není zapsané — jinak by faktura
   * držela doplněk vrátit … napořád."* The button is the whole of what keeps that receivable
   * from sticking, so what it hangs on is worth pinning from both sides.
   */
  it('asks for the refund until one is recorded, and then asks for nothing', () => {
    let waiting = invoiceActions(aCorrection(), REFERENCE, 'detail')
    assert.equal(waiting.primary?.label, 'Označit vrácení…')

    let done = aCorrection({ refund: { actKey: null, on: REFERENCE } })
    assert.equal(invoiceActions(done, REFERENCE, 'detail').primary, null)
  })

  /* Storno takes the question away rather than leaving it open for ever: nothing is owed back
     on a document that no longer stands, and `7j` makes cancelling the way out. */
  it('asks for no refund once it is cancelled', () => {
    let cancelled = aCorrection({ status: 'cancelled' })

    assert.equal(invoiceActions(cancelled, REFERENCE, 'detail').primary, null)
  })

  /* The menu is the whole menu minus the promoted act, so the primary must not also be in it. */
  it('does not repeat the refund in the menu', () => {
    assert.ok(!labels(aCorrection(), 'detail').includes('Označit vrácení…'))
  })

  /* `7j`: a further correction is issued from the invoice, never from the minus document — and
     nothing is owed on one, so there is no payment to record either. */
  it('is neither corrected again nor marked paid', () => {
    let menu = labels(aCorrection())

    assert.ok(!menu.includes('Vystavit opravný doklad'))
    assert.ok(!menu.includes('Označit jako zaplacenou'))
  })
})

/*
 * `Řádek tabulky → Menu řádku` bans two names for one target because the reader cannot tell
 * they are the same bytes. One name over two targets is the same fault mirrored, and this
 * pair is where it would happen: both undo something and both end with the invoice among
 * the unpaid, but one deletes every payment and the other deletes none.
 */
/*
 * `7d`, row *ODD20260004 — zvýšení*: the invoice's acts for its state, less what the row crosses
 * out — *„Označit vrácení, úprava, duplikace, další oprava, poznámka"*.
 */
describe('a corrective document that raises the invoice', () => {
  function anIncrease(state: InvoiceState, overrides: Partial<Invoice> = {}): Invoice {
    return anInvoice(state, {
      corrects: { id: 'i1', number: '20260008' },
      series: 'correction',
      versions: [A_VERSION],
      ...overrides,
    })
  }

  let crossedOut = [
    'Označit vrácení…',
    'Upravit',
    'Vrátit k opravě…',
    'Duplikovat jako nový koncept',
    'Vystavit opravný doklad',
    'Přidat interní poznámku',
  ]

  for (let state of ['issued', 'sent', 'overdue', 'partial', 'paid'] as const) {
    it(`offers none of what 7d crosses out — ${state}`, () => {
      let reference = state === 'overdue' ? REFERENCE.add({ days: 30 }) : REFERENCE
      let actions = invoiceActions(anIncrease(state), reference, 'list')
      let offered = [
        ...actions.menu.flat().map((action) => action.label),
        ...(actions.primary === null ? [] : [actions.primary.label]),
      ]

      for (let label of crossedOut) assert.ok(!offered.includes(label), label)
    })
  }

  it('asks for the payment and the reminder the way an invoice does', () => {
    assert.equal(
      invoiceActions(anIncrease('sent'), REFERENCE, 'detail').primary?.label,
      'Označit jako zaplacenou',
    )
    assert.equal(
      invoiceActions(anIncrease('overdue'), REFERENCE.add({ days: 30 }), 'detail').primary?.label,
      'Poslat upomínku',
    )
    assert.ok(labels(anIncrease('sent')).includes('Stornovat…'))
  })

  it('offers the reminder only once it is overdue', () => {
    assert.ok(!labels(anIncrease('sent')).includes('Poslat upomínku'))
    assert.ok(!labels(anIncrease('partial')).includes('Poslat upomínku'))
  })
})

describe('one name, one target', () => {
  /* Keyed rather than listed: a state added to the union without a key here fails the
     typecheck, where a missing item in an array would just narrow the guard in silence. */
  let states = Object.keys({
    cancelled: true,
    correcting: true,
    correction: true,
    draft: true,
    issued: true,
    overdue: true,
    overpaid: true,
    paid: true,
    partial: true,
    sent: true,
    uncollectible: true,
    undelivered: true,
  } satisfies Record<InvoiceState, true>) as InvoiceState[]

  function everyAction(state: InvoiceState) {
    let { menu, primary } = invoiceActions(anInvoice(state), REFERENCE)
    return [...menu.flat(), ...(primary === null ? [] : [primary])]
  }

  it('says "Vrátit mezi nezaplacené" only where payments are dropped', () => {
    for (let state of states) {
      for (let action of everyAction(state)) {
        if (action.label !== 'Vrátit mezi nezaplacené') continue

        assert.match(
          action.post ?? '',
          /\/mark-unpaid$/,
          `${state} promises to drop payments and posts elsewhere`,
        )
      }
    }
  })

  it('says "Vrátit odpis" only where the write-off is undone', () => {
    for (let state of states) {
      for (let action of everyAction(state)) {
        if (action.label !== 'Vrátit odpis') continue

        assert.match(action.post ?? '', /\/restore$/, `${state} undoes a write-off elsewhere`)
      }
    }
  })
})

/*
 * The header of this module promises that an ellipsis means a confirmation follows. That
 * promise is only kept if such an action links to the question's own address instead of
 * posting straight through.
 */
describe('actions that promise a confirmation ask for one', () => {
  function find(invoice: Invoice, label: string) {
    let all = invoiceActions(invoice, REFERENCE, 'detail')
    return [...all.menu.flat(), ...(all.primary === null ? [] : [all.primary])].find(
      (action) => action.label === label,
    )
  }

  it('sends every ellipsis label to the act’s own path rather than posting', () => {
    for (let [status, label, act] of [
      ['sent', 'Stornovat…', 'cancel'],
      ['draft', 'Smazat koncept…', 'discard'],
    ] as const) {
      let invoice = anInvoice(status)
      let action = find(invoice, label)

      assert.ok(action !== undefined, `${label} should be offered for ${status}`)
      assert.equal(action.post, undefined, `${label} must not post straight through`)
      assert.equal(action.href, `/invoices/issued/${invoice.id}/${act}`)
      assert.equal(action.asksFirst, true, `${label} must be one the card can take over`)
    }
  })

  /* Not dangerous, but it needs a date — which month the money lands in is a fact
     only the person entering it knows. */
  it('asks before recording a payment, because the date cannot be guessed', () => {
    let invoice = anInvoice('sent')
    let action = find(invoice, 'Označit jako zaplacenou')

    assert.equal(action?.post, undefined)
    assert.equal(action?.href, `/invoices/issued/${invoice.id}/mark-paid`)
  })

  /* `10a`, since 2 Sep 2026: the question keeps its address wherever the act was chosen, and
     the screen underneath stays out of it — *„filtr je můj pohled, ne součást otázky"*. */
  it('asks at the same address from a row as from the doklad', () => {
    let invoice = anInvoice('sent')
    let all = invoiceActions(invoice, REFERENCE, 'list')
    let fromRow = [...all.menu.flat(), ...(all.primary === null ? [] : [all.primary])].find(
      (action) => action.label === 'Označit jako zaplacenou',
    )

    assert.equal(fromRow?.href, find(invoice, 'Označit jako zaplacenou')?.href)
  })

  it('leaves reversible actions posting directly', () => {
    let duplicate = find(anInvoice('paid'), 'Duplikovat jako nový koncept')

    assert.ok(duplicate?.post !== undefined, 'duplicating is reversible — no dialog')
  })
})

/**
 * `7k`: the note is edited in a popover by the document, so the item that opens it can only
 * be a button where that popover exists. From a row it is still a route to the doklad — the
 * one place the panel is drawn.
 */
describe('the internal note opens where the panel is', () => {
  function noteOn(surface: 'detail' | 'list', note = '') {
    return invoiceActions(anInvoice('sent', { internalNote: note }), REFERENCE, surface)
      .menu.flat()
      .find((action) => action.label.endsWith('interní poznámku'))
  }

  /*
   * From 13 Aug 2026 the detail's menu does not carry it: the note has a row of its own in the
   * head, and one field has one trigger per surface. The fact that the document *keeps* a note
   * survives as its own answer, because the head's row hangs on it.
   */
  it('is not in the detail’s menu, which has the row instead', () => {
    let all = invoiceActions(anInvoice('sent'), REFERENCE, 'detail')

    assert.equal(noteOn('detail'), undefined)
    assert.equal(all.internalNote, true, 'the document still keeps a note — the head draws it')
  })

  /* Where the note does not belong, neither does the row: `Opravný doklad` on a minus
     document, and a cancelled invoice, which keeps only its file and a fresh start. */
  it('says where a document keeps no note at all', () => {
    assert.equal(invoiceActions(anInvoice('cancelled'), REFERENCE, 'detail').internalNote, false)
  })

  /*
   * From 13 Aug 2026 a row edits in place. Until then the item navigated to the doklad, which
   * is the thing an item called *Upravit* must not do: it promises an edit and delivers a page.
   */
  it('edits from a row rather than sending anybody to the doklad', () => {
    let note = noteOn('list')

    assert.ok(note?.popover?.startsWith('internal-note-'), 'the row opens a panel of its own')
    assert.equal(note?.href, undefined, 'and goes nowhere')
  })

  /*
   * Answered 13 Aug 2026. A document with no note has nothing to edit, and the same
   * distinction decides whether the detail's head draws the note at all — so the two must be
   * read off one fact rather than each off its own.
   */
  it('says which of the two it is about to do', () => {
    assert.equal(noteOn('list')?.label, 'Přidat interní poznámku')
    assert.equal(noteOn('list', 'Volat Vzorové')?.label, 'Upravit interní poznámku')
  })
})

/**
 * `5d`, the act that names itself whole.
 *
 * The two things this holds down are the two the design is most explicit about: the label is
 * the *document's* delivery and never a fixed word, and no label anywhere carries an ellipsis —
 * *„mezi stiskem a vystavením nestojí nic"*, and `6d` drew one for a while by mistake.
 */
describe('the issuing act and its one-off variants', () => {
  function draft(delivery: InvoiceDelivery): Invoice {
    return anInvoice('draft', { delivery })
  }

  it('names the act after the way this document leaves', () => {
    assert.equal(
      invoiceActions(draft('email'), REFERENCE, 'detail').primary?.label,
      'Vystavit a odeslat',
    )
    assert.equal(
      invoiceActions(draft('print'), REFERENCE, 'detail').primary?.label,
      'Vystavit a vytisknout',
    )
  })

  it('offers all four acts under the arrow, in the order 5d draws them', () => {
    let primary = invoiceActions(draft('email'), REFERENCE, 'detail').primary

    assert.deepEqual(
      primary?.variants?.map((variant) => variant.label),
      ['Vystavit a odeslat', 'Vystavit a vytisknout', 'Vystavit a stáhnout PDF', 'Vystavit'],
    )
    assert.deepEqual(
      primary?.variants?.map((variant) => variant.value),
      ['send', 'print', 'pdf', 'plain'],
    )
  })

  /* The act is the panel's picked row, so the two can never name different things. */
  it('points the act at the variant the delivery already chose', () => {
    assert.equal(invoiceActions(draft('email'), REFERENCE, 'detail').primary?.value, 'send')
    assert.equal(invoiceActions(draft('print'), REFERENCE, 'detail').primary?.value, 'print')
  })

  /* `5d` draws the current act picked out, and the panel says so by putting it first. */
  it('puts the chosen row at the top of the panel', () => {
    assert.deepEqual(
      issueVariantRows('print').map((row) => row.value),
      ['print', 'send', 'pdf', 'plain'],
    )
    assert.equal(issueVariantRows('send')[0]?.value, 'send')
  })

  it('writes the state beside the one act whose name does not say it', () => {
    let variants = invoiceActions(draft('email'), REFERENCE, 'detail').primary?.variants ?? []
    let plain = variants.find((variant) => variant.value === 'plain')

    assert.equal(plain?.label, 'Vystavit')
    assert.equal(plain?.note, '— zůstane K odeslání')
  })

  /* `Řádek tabulky → Menu řádku`, widened on 20 Aug 2026: three dots mean a confirmation dialog,
     on an item and on a button alike, and a screen where work happens is not marked with one. */
  it('puts an ellipsis on nothing', () => {
    let actions = invoiceActions(draft('email'), REFERENCE, 'detail')
    let labels = [
      actions.primary?.label ?? '',
      ...(actions.primary?.variants ?? []).map((variant) => variant.label),
    ]

    for (let label of labels) assert.ok(!label.includes('…'), `${label} promises a dialog`)
  })

  /*
   * `Seznam faktur - akce v seznamu 3d`: *„Jedna akce podle stavu + «⋯»"*, and *„Dvě akce vedle sebe v řádku
   * nikdy."* So a row gets neither the composed name nor the arrow — it issues plainly, and the
   * doklad stays `K odeslání`, which is the state the list is watching for.
   */
  it('issues plainly from a row, with no arrow and no exceptions in the menu', () => {
    for (let delivery of ['email', 'print'] as InvoiceDelivery[]) {
      let actions = invoiceActions(draft(delivery), REFERENCE, 'list')

      assert.equal(actions.primary?.label, 'Vystavit')
      assert.equal(actions.primary?.variants, undefined, 'the row drew an arrow')
      assert.deepEqual(
        actions.menu.flat().map((action) => action.label),
        ['Otevřít doklad', 'Upravit', 'Duplikovat jako nový koncept', 'Smazat koncept…'],
      )
    }
  })
})

/**
 * `5d`'s last panel row, and the one value it can ever write.
 *
 * The card has three deliveries and the invoice two, so remembering paper would mean choosing
 * *Osobně* or *Poštou* on somebody's behalf — *„Za jednu ušetřenou otázku si aplikace do
 * adresáře napíše větu, kterou nikdo neřekl."*
 */
describe('what Zapamatovat u odběratele is drawn under', () => {
  it('offers to remember e-mail where the card still says something else', () => {
    assert.equal(offersRemember('email', 'in-person'), true)
    assert.equal(offersRemember('email', 'post'), true)
  })

  it('says nothing where the card already agrees', () => {
    assert.equal(offersRemember('email', 'email'), false)
  })

  it('never stands above a print act, whatever the card says', () => {
    assert.equal(offersRemember('print', 'email'), false)
    assert.equal(offersRemember('print', 'in-person'), false)
  })

  /* An invoice whose customer was typed inline has no card to write to. */
  it('says nothing when there is no card at all', () => {
    assert.equal(offersRemember('email', null), false)
  })
})

/** A landing arriving from outside the set does the least, never the most. */
describe('reading the landing off a form', () => {
  it('takes the four the design draws', () => {
    assert.equal(readIssueLanding('send'), 'send')
    assert.equal(readIssueLanding('print'), 'print')
    assert.equal(readIssueLanding('pdf'), 'pdf')
    assert.equal(readIssueLanding('plain'), 'plain')
  })

  /* Every `Vystavit` posted before this field existed carries none of it. */
  it('falls back to the act that only issues', () => {
    assert.equal(readIssueLanding(''), 'plain')
    assert.equal(readIssueLanding('odeslat'), 'plain')
  })
})
