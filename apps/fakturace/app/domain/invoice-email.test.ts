import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedSettings, createSeedState } from '../data/fixtures.server.ts'
import {
  fillTemplate,
  paymentLines,
  renderInvoiceEmail,
  renderReminderEmail,
} from './invoice-email.ts'
import type { Invoice } from './invoice.ts'
import { namedAuthor } from './person.ts'

const REFERENCE = Temporal.PlainDate.from('2026-07-28')

function anInvoice(): Invoice {
  let invoice = createSeedState(REFERENCE).invoices.find(
    (candidate) => candidate.status === 'sent' && candidate.number !== null,
  )
  assert.ok(invoice !== undefined, 'the fixture set must contain a sent invoice')
  return invoice
}

describe('fillTemplate', () => {
  it('substitutes every occurrence', () => {
    assert.equal(fillTemplate('{a} a zas {a}', { a: 'X' }), 'X a zas X')
  })

  /* A settings field with a typo in it should show the typo, not silently swallow
     a sentence. */
  it('leaves an unknown placeholder exactly as it was typed', () => {
    assert.equal(fillTemplate('{cislo} {neco}', { cislo: '20260009' }), '20260009 {neco}')
  })
})

describe('renderInvoiceEmail', () => {
  it('fills the number, the amount and the due date into the body', () => {
    let invoice = anInvoice()
    let message = renderInvoiceEmail(invoice, createSeedSettings())

    assert.ok(message.body.includes(invoice.number!))
    assert.ok(!message.body.includes('{'), 'no placeholder may survive')
    assert.match(message.subject, new RegExp(invoice.number!))
  })

  /*
   * Only the addressee. Copies moved to `invoice-recipients.ts` when `8b` made "who
   * gets this" one list built from the card and from Settings — a template has no
   * business deciding it.
   */
  it('addresses the invoice and says nothing about copies', () => {
    let invoice = anInvoice()

    assert.equal(renderInvoiceEmail(invoice, createSeedSettings()).to, invoice.deliveryEmail)
  })
})

describe('renderReminderEmail', () => {
  it('says it is a reminder in the subject', () => {
    let message = renderReminderEmail(anInvoice(), createSeedSettings())

    assert.match(message.subject, /po splatnosti/)
  })
})

/*
 * `5c`: the customer who already holds version 1 gets told which document counts. What
 * decides it is a *send* under a lower version, not the version count — a second render
 * nobody was shown replaces nothing.
 */
describe('a document that replaces one the customer already has', () => {
  const settings = createSeedSettings()

  function withVersions(invoice: Invoice, current: number, sentVersion: number | null): Invoice {
    return {
      ...invoice,
      history: [
        ...invoice.history.filter((event) => event.kind !== 'sent'),
        ...(sentVersion === null
          ? []
          : [
              {
                amount: null,
                at: Temporal.PlainDateTime.from('2026-07-09T09:12'),
                by: namedAuthor('Marek Vzorový'),
                channel: 'email' as const,
                detail: 'ucetni@external.test',
                kind: 'sent' as const,
                occurredOn: null,
                signer: null,
                versionNumber: sentVersion,
              },
            ]),
      ],
      versions: Array.from({ length: current }, (_unused, index) => ({
        versionNumber: index + 1,
      })) as Invoice['versions'],
    }
  }

  it('says so, above the template rather than below it', () => {
    let message = renderInvoiceEmail(withVersions(anInvoice(), 2, 1), settings)

    assert.match(message.body, /^Tato faktura nahrazuje/)
    assert.ok(message.body.length > 'Tato faktura nahrazuje'.length, 'the template still follows')
  })

  it('marks the subject so a mailbox tells the two apart unopened', () => {
    let message = renderInvoiceEmail(withVersions(anInvoice(), 2, 1), settings)

    assert.match(message.subject, /^Opravená faktura /)
  })

  /* Nothing went out under the old version, so there is nothing to replace. */
  it('stays quiet when the earlier version was never sent', () => {
    let message = renderInvoiceEmail(withVersions(anInvoice(), 2, null), settings)

    assert.doesNotMatch(message.body, /nahrazuje/)
    assert.match(message.subject, /^Faktura /)
  })

  /* The first send of the first version replaces nothing either. */
  it('stays quiet on the version the customer is being given for the first time', () => {
    let message = renderInvoiceEmail(withVersions(anInvoice(), 1, 1), settings)

    assert.doesNotMatch(message.body, /nahrazuje/)
    assert.match(message.subject, /^Faktura /)
  })
})

/*
 * `7j`: *„Doklad nemá splatnost, variabilní symbol ani QR kód — platební souřadnice na něm
 * nejsou, protože se nic neplatí."* The sheet has drawn it that way from the start and the
 * message follows it, which is where `8b` left the two predicates to be reconciled.
 */
describe('what the message says about the money on a corrective document', () => {
  function aCorrection(): Invoice {
    return {
      ...anInvoice(),
      corrects: { id: 'i1', number: '20260008' },
      series: 'correction',
      total: -anInvoice().total,
    }
  }

  it('carries the figure and nothing to pay it with', () => {
    let lines = paymentLines(aCorrection())

    assert.deepEqual(
      lines.map((line) => line.label),
      ['Částka'],
    )
  })

  /* The one that would invite a second payment: the number of a corrective document is not a
     variable symbol, and `7i` builds on it not being one. */
  it('never turns the ODD number into a variable symbol', () => {
    let coordinates = paymentLines(aCorrection()).map((line) => line.label)

    for (let absent of ['Číslo účtu', 'Variabilní symbol', 'Splatnost']) {
      assert.ok(!coordinates.includes(absent), absent)
    }
  })

  /* An ordinary invoice is untouched by the branch above — the transfer still carries all four. */
  it('leaves an invoice paid by transfer with its coordinates', () => {
    let coordinates = paymentLines(anInvoice()).map((line) => line.label)

    assert.deepEqual(coordinates, ['Částka', 'Číslo účtu', 'Variabilní symbol', 'Splatnost'])
  })

  /* `8a`: *„Částka je týž řádek jako u faktury — směr peněz nese znaménko, ne druhý název."* */
  it('says which way the money goes with a sign, not with a second label', () => {
    let [line] = paymentLines(aCorrection())

    assert.equal(line?.label, 'Částka')
    /* U+2212 tight against the figure: the sign of the number, not an operation on it. */
    assert.match(line?.value ?? '', /^\u2212\d/u, 'the amount does not read as a minus')
  })
})

/*
 * The message a corrective document goes out with, which `8a` composes here rather than filling
 * from the template in Nastavení — that one is the association's text about an invoice, and on a
 * minus document it was false twice over.
 */
/* `8a`, 13 Sep 2026: an increase is a request to pay, and says so with the invoice's coordinates. */
describe('the message a corrective document that raises the invoice goes out with', () => {
  let settings = createSeedSettings()

  function anIncrease(): Invoice {
    return {
      ...anInvoice(),
      corrects: { id: 'i1', number: '20260014' },
      number: 'ODD20260004',
      payment: 'bank',
      series: 'correction',
      total: 3500_00,
    }
  }

  it('asks for the amount in the heading and keeps the subject of both directions', () => {
    let message = renderInvoiceEmail(anIncrease(), settings)

    assert.equal(message.subject, `Opravný doklad ODD20260004 — ${settings.supplier.name}`)
    assert.match(message.title, /^Opravný doklad ODD20260004 k\u00a0úhradě 3\s500,00\sKč$/u)
    assert.match(
      message.body,
      /posíláme opravný doklad k faktuře 20260014, kterým se částka zvyšuje\./,
    )
    assert.ok(!message.body.includes('fakturu'), 'the invoice template answered')
  })

  it("carries the invoice's coordinates, with the corrected invoice as the symbol", () => {
    let lines = paymentLines(anIncrease())

    assert.deepEqual(
      lines.map((line) => line.label),
      ['Částka', 'Číslo účtu', 'Variabilní symbol', 'Splatnost'],
    )
    assert.equal(lines.find((line) => line.label === 'Variabilní symbol')?.value, '20260014')
  })
})

/* `8c`, second message: the reminder of an increase names the document and reads no template. */
describe('the reminder of a corrective document that raises the invoice', () => {
  let seeded = createSeedSettings()
  let settings = {
    ...seeded,
    invoice: { ...seeded.invoice, reminderTemplate: 'ŠABLONA Z NASTAVENÍ {cislo}' },
  }

  function anIncrease(): Invoice {
    return {
      ...anInvoice(),
      corrects: { id: 'i1', number: '20260014' },
      number: 'ODD20260004',
      payment: 'bank',
      series: 'correction',
      total: 3500_00,
    }
  }

  it('names the corrective document in the subject, the heading and the body', () => {
    let message = renderReminderEmail(anIncrease(), settings)

    assert.equal(message.subject, 'Připomínka — opravný doklad ODD20260004 po splatnosti')
    assert.equal(message.title, 'Opravný doklad ODD20260004 zůstává neuhrazený')
    assert.match(
      message.body,
      /opravný doklad ODD20260004 k faktuře 20260014 jsme zatím nedostali zaplacený\./,
    )
  })

  it('reads nothing from the template and never calls itself a faktura', () => {
    let message = renderReminderEmail(anIncrease(), settings)
    let whole = `${message.subject}\n${message.title}\n${message.body}`

    assert.ok(!whole.includes('ŠABLONA'), 'the template in Nastavení answered')
    assert.ok(!whole.includes('Faktura ODD20260004'), 'the document is called a faktura')
  })
})

describe('the message a corrective document goes out with', () => {
  let settings = createSeedSettings()

  function aCorrection(): Invoice {
    return {
      ...anInvoice(),
      corrects: { id: 'i1', number: '20260014' },
      number: 'ODD20260001',
      series: 'correction',
      total: -anInvoice().total,
    }
  }

  it('names the kind of document in the subject and in the heading', () => {
    let message = renderInvoiceEmail(aCorrection(), settings)

    assert.equal(message.subject, `Opravný doklad ODD20260001 — ${settings.supplier.name}`)
    assert.match(message.title, /^Opravný doklad ODD20260001 není/)
  })

  /*
   * The one guarantee `8a` makes about how the heading wraps: the identification may break
   * anywhere, the claim may not. Two no-break spaces are the whole of it.
   */
  it('holds není k úhradě together with no-break spaces', () => {
    assert.ok(renderInvoiceEmail(aCorrection(), settings).title.endsWith('není\u00a0k\u00a0úhradě'))
  })

  it('says what it is sending, and names the invoice it corrects', () => {
    let message = renderInvoiceEmail(aCorrection(), settings)

    assert.match(message.body, /posíláme opravný doklad k faktuře 20260014\./)
  })

  /*
   * The check design asked for by name: one test on absence covers all three untruths the
   * template carried — that it is an invoice, that payment details follow, and the coordinates
   * `7j` forbids.
   */
  it('carries none of the three untruths the invoice template brought', () => {
    let message = renderInvoiceEmail(aCorrection(), settings)
    let whole = `${message.subject}\n${message.title}\n${message.body}`

    for (let untruth of ['fakturu', 'údaje k platbě', 'Variabilní symbol', 'Splatnost']) {
      assert.ok(!whole.includes(untruth), untruth)
    }
  })

  /* The association's own text is not read at all, however it was rewritten. */
  it('ignores the template, whatever the association put in it', () => {
    let rewritten = {
      ...settings,
      invoice: { ...settings.invoice, emailTemplate: 'Zaplaťte prosím {castka} do {splatnost}.' },
    }

    assert.doesNotMatch(renderInvoiceEmail(aCorrection(), rewritten).body, /Zaplaťte/)
  })
})
