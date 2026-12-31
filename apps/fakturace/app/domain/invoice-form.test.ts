import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedSettings } from '../data/fixtures.server.ts'
import type { Customer } from './customer.ts'
import type { InvoiceFormValues } from './invoice-form.ts'
import {
  applyPickedCustomer,
  buildInvoiceDraft,
  checkInvoiceForm,
  createEmptyFormValues,
  hasErrors,
  listInvoiceFormErrors,
  listSaveBlockerProblems,
  readInvoiceForm,
  toFormData,
} from './invoice-form.ts'
import { DEFAULT_UNITS } from './public/units.ts'

/**
 * `toFormData` is what the preview page emits as hidden inputs and `readInvoiceForm`
 * is what reads them back on the way out. If the two ever drift apart, a user comes
 * back from the preview to a form that has quietly lost something — so they are
 * tested as a pair rather than one at a time.
 */

function valuesOf(overrides: Partial<InvoiceFormValues> = {}): InvoiceFormValues {
  return {
    customer: {
      city: 'Brno',
      identificationNumber: '12345678',
      name: 'Příkladná s. r. o.',
      street: 'Příkladná 5',
      taxNumber: 'CZ12345678',
      zip: '000 05',
    },
    customerId: 'c3',
    deliveryEmail: 'ucetni@external.test',
    dueDate: '2026-08-11',
    dueDays: '14',
    issueDate: '2026-07-28',
    items: [{ description: 'Inzerce 1/2 strany', quantity: '1', unit: 'ks', unitPrice: '3500.00' }],
    note: 'Děkujeme za spolupráci.',
    orderNumber: '',
    delivery: 'email',
    payment: 'bank',
    rounding: 'none',
    ...overrides,
  }
}

function customerOf(overrides: Partial<Customer>): Customer {
  return {
    archived: false,
    ccEmail: '',
    city: 'Praha 1',
    contactName: '',
    created: null,
    delivery: 'email',
    dueDays: null,
    email: 'ucetni@external.test',
    founder: '',
    identificationNumber: '10000001',
    id: 'c1',
    name: 'Příkladná s. r. o.',
    note: '',
    payment: 'bank',
    phone: '',
    rounding: 'none',
    street: 'Ukázková 1',
    taxNumber: '',
    updated: null,
    zip: '000 09',
    ...overrides,
  }
}

describe('toFormData', () => {
  it('round-trips through readInvoiceForm', () => {
    let values = valuesOf()

    assert.deepEqual(readInvoiceForm(toFormData(values), DEFAULT_UNITS), values)
  })

  it('keeps item rows paired across several rows', () => {
    let values = valuesOf({
      items: [
        { description: 'Inzerce', quantity: '2', unit: 'ks', unitPrice: '3500.00' },
        { description: 'Grafika', quantity: '1.5', unit: 'hod', unitPrice: '600.00' },
        { description: 'Distribuce', quantity: '300', unit: 'výtisk', unitPrice: '4.50' },
      ],
    })

    assert.deepEqual(readInvoiceForm(toFormData(values), DEFAULT_UNITS).items, values.items)
  })

  it('round-trips a form that is still mostly empty', () => {
    // Nothing about a preview requires a valid invoice at this stage — the values
    // have to survive the trip whatever state they are in.
    let values = valuesOf({
      customer: {
        city: '',
        identificationNumber: '',
        name: '',
        street: '',
        taxNumber: '',
        zip: '',
      },
      deliveryEmail: '',
      dueDate: '',
      items: [{ description: '', quantity: '1', unit: 'ks', unitPrice: '' }],
      note: '',
      orderNumber: '',
      delivery: 'email' as const,
      payment: 'bank' as const,
      rounding: 'none' as const,
    })

    assert.deepEqual(readInvoiceForm(toFormData(values), DEFAULT_UNITS), values)
  })

  it('round-trips a table with no rows as no rows', () => {
    let values = valuesOf({ items: [] })

    assert.deepEqual(readInvoiceForm(toFormData(values), DEFAULT_UNITS), values)
  })
})

describe('the ghost row at the foot of the items table', () => {
  it('becomes one more row, in the shape a new row starts in', () => {
    let formData = toFormData(
      valuesOf({
        items: [{ description: 'Inzerce', quantity: '2', unit: 'hod', unitPrice: '350' }],
      }),
    )
    formData.set('item.new', 'Tisk letáků')

    assert.deepEqual(readInvoiceForm(formData, DEFAULT_UNITS).items, [
      { description: 'Inzerce', quantity: '2', unit: 'hod', unitPrice: '350' },
      { description: 'Tisk letáků', quantity: '1', unit: 'ks', unitPrice: '' },
    ])
  })

  it('starts with no unit where Settings offer no ks', () => {
    let formData = toFormData(valuesOf({ items: [] }))
    formData.set('item.new', 'Tisk letáků')

    assert.equal(readInvoiceForm(formData, ['hod']).items[0]?.unit, '')
  })

  it('adds nothing while it is empty', () => {
    let formData = toFormData(valuesOf({ items: [] }))
    formData.set('item.new', '  ')

    assert.deepEqual(readInvoiceForm(formData, DEFAULT_UNITS).items, [])
  })
})

describe('a new invoice', () => {
  it('opens with no item rows', () => {
    let values = createEmptyFormValues(Temporal.PlainDate.from('2026-08-10'), createSeedSettings())

    assert.deepEqual(values.items, [])
  })
})

/**
 * The three volumes an error is allowed to have, as the design settled them: the field
 * says it quietly while you type, the line total refuses to add up, and the summary says
 * it in a sentence.
 *
 * Only the third one is a domain rule. `parseAmount('500 Kč')` is 0, so an amount nobody
 * could read would otherwise be billed as nothing at all — silently, because a price of
 * zero is a legal price.
 */
const settings = createSeedSettings()

describe('checkInvoiceForm on numbers that are not numbers', () => {
  it('refuses an amount it cannot read, rather than billing it as zero', () => {
    let errors = checkInvoiceForm(
      valuesOf({
        items: [{ description: 'Grafické práce', quantity: '1', unit: 'ks', unitPrice: '500 Kč' }],
      }),
      settings,
    )

    assert.equal(errors.items[0]?.unitPrice, 'Zadejte pouze číslo, bez měny.')
  })

  it('says the value is not a number, not that it is not positive', () => {
    // 'dva' parses to 0, and "Množství musí být kladné" would send somebody looking for
    // a zero they never typed.
    let errors = checkInvoiceForm(
      valuesOf({
        items: [{ description: 'Grafické práce', quantity: 'dva', unit: 'ks', unitPrice: '500' }],
      }),
      settings,
    )

    assert.equal(errors.items[0]?.quantity, 'Zadejte množství jako číslo, například 1,5.')
  })

  it('still reports an empty quantity as not positive', () => {
    let errors = checkInvoiceForm(
      valuesOf({
        items: [{ description: 'Grafické práce', quantity: '', unit: 'ks', unitPrice: '500' }],
      }),
      settings,
    )

    assert.equal(errors.items[0]?.quantity, 'Zadejte kladné množství.')
  })

  it('takes a half-typed number, because the person is still typing', () => {
    let errors = checkInvoiceForm(
      valuesOf({
        items: [
          { description: 'Grafické práce', quantity: '1', unit: 'ks', unitPrice: '1 234,50' },
        ],
      }),
      settings,
    )

    assert.equal(hasErrors(errors), false)
  })

  it('leaves a line without a unit without one', () => {
    // A paušál is not measured in anything, and "1 ks" of one would be invented —
    // the design settled that an empty MJ is a value, not a gap to fill in.
    let draft = buildInvoiceDraft(
      valuesOf({
        items: [
          {
            description: 'Provozní náklady, 1. pololetí',
            quantity: '1',
            unit: '',
            unitPrice: '90000',
          },
        ],
      }),
      settings,
    )

    assert.equal(draft?.items[0]?.unit, '')
  })

  it('names the row by its description where there is one', () => {
    /* The prefix names the coordinates the summary does not show — column and row both,
       because it is read with the table out of sight. */
    let errors = checkInvoiceForm(
      valuesOf({
        items: [
          { description: 'Materiál na workshop', quantity: '1', unit: 'ks', unitPrice: '500 Kč' },
        ],
      }),
      settings,
    )

    assert.deepEqual(errors.form, [
      {
        anchor: { column: 'unitPrice', index: 0, kind: 'item' },
        message: 'Cena za MJ u položky „Materiál na workshop“: Zadejte pouze číslo, bez měny.',
      },
    ])
  })

  it('puts every row error in the summary, naming the row', () => {
    // The items table draws no message of its own, so away from it a row error has
    // nothing on screen that says which row or why.
    let errors = checkInvoiceForm(
      valuesOf({
        items: [
          { description: 'Grafické práce', quantity: '1', unit: 'ks', unitPrice: '500' },
          { description: '', quantity: '1', unit: 'ks', unitPrice: 'abc' },
        ],
      }),
      settings,
    )

    /* Column order, left to right — the same order the sentences take under the row. The
       anchor travels with each one, so the bullet above the form can jump to that cell. */
    assert.deepEqual(errors.form, [
      {
        anchor: { column: 'description', index: 1, kind: 'item' },
        message: 'Popis u položky 2: Vyplňte popis položky.',
      },
      {
        anchor: { column: 'unitPrice', index: 1, kind: 'item' },
        message: 'Cena za MJ u položky 2: Zadejte pouze číslo, bez měny.',
      },
    ])
  })
})

/**
 * `9c`: *"Koncept se uloží i s chybami — vystavení je zamčené, dokud nejsou opravené."*
 *
 * So the two functions disagree on purpose, and these are the cases that prove it: what
 * `checkInvoiceForm` reports, `buildInvoiceDraft` still stores — unless storing it would
 * mean writing down a figure nobody typed.
 */
describe('a draft is built from values that are still wrong', () => {
  it('stores a row whose description has not been written yet', () => {
    let values = valuesOf({
      items: [{ description: '', quantity: '1', unit: 'ks', unitPrice: '500' }],
    })

    assert.equal(checkInvoiceForm(values, settings).items[0]?.description, 'Vyplňte popis položky.')
    assert.equal(buildInvoiceDraft(values, settings)?.items[0]?.description, '')
  })

  it('stores a party with no name, a short IČO and an address-shaped e-mail', () => {
    let values = valuesOf({
      customer: {
        city: '',
        identificationNumber: '123',
        name: '',
        street: '',
        taxNumber: '',
        zip: '',
      },
      deliveryEmail: 'ucetni@priklad',
    })

    let errors = checkInvoiceForm(values, settings)
    assert.equal(errors.customer.name, 'Vyplňte název odběratele.')
    assert.equal(errors.customer.identificationNumber, 'IČO musí mít osm číslic.')
    assert.notEqual(errors.deliveryEmail, undefined)

    assert.equal(buildInvoiceDraft(values, settings)?.customer.identificationNumber, '123')
  })

  it('stores a form with no item rows at all', () => {
    let values = valuesOf({ items: [] })

    assert.deepEqual(listInvoiceFormErrors(checkInvoiceForm(values, settings)), [
      'Faktura musí mít alespoň jednu položku.',
    ])
    assert.deepEqual(buildInvoiceDraft(values, settings)?.items, [])
  })

  it('refuses a blank issue date, which no row can hold', () => {
    // `invoices.issue_date` is NOT NULL and the year filter is derived from it, so there
    // is no draft to store — unlike a blank due date, which means the default term.
    let values = valuesOf({ issueDate: '' })

    assert.equal(
      checkInvoiceForm(values, settings).issueDate,
      'Vyplňte datum vystavení ve tvaru dd.mm.rrrr.',
    )
    assert.equal(buildInvoiceDraft(values, settings), null)
  })

  it('refuses an unreadable figure rather than storing it as zero', () => {
    // "Nula je tvrzení („je to zdarma“), pomlčka je přiznání („neumím to spočítat“)" —
    // `Chybový stav pole`, 5. 8. 2026. There is no column for the admission.
    for (let row of [
      { description: 'Grafické práce', quantity: 'dva', unit: 'ks', unitPrice: '500' },
      { description: 'Grafické práce', quantity: '1', unit: 'ks', unitPrice: '500 Kč' },
    ]) {
      assert.equal(buildInvoiceDraft(valuesOf({ items: [row] }), settings), null)
    }
  })

  it('stores a due date that precedes the issue date, and says so', () => {
    let values = valuesOf({ dueDate: '2026-07-01', issueDate: '2026-07-28' })

    assert.equal(
      checkInvoiceForm(values, settings).dueDate,
      'Datum splatnosti nemůže předcházet datu vystavení.',
    )
    assert.equal(buildInvoiceDraft(values, settings)?.dueDate.toString(), '2026-07-01')
  })

  it('stores a row with nothing quantified and nothing charged', () => {
    // A blank number is not an unreadable one: `readsAsNumber('')` is true, so this is a
    // figure of nought — a value the columns hold and the design allows on a gift.
    let values = valuesOf({
      items: [{ description: 'Grafické práce', quantity: '', unit: 'ks', unitPrice: '' }],
    })

    let errors = checkInvoiceForm(values, settings)
    assert.equal(errors.items[0]?.quantity, 'Zadejte kladné množství.')

    let draft = buildInvoiceDraft(values, settings)
    assert.equal(draft?.items[0]?.quantity, 0)
    assert.equal(draft?.items[0]?.unitPrice, 0)
  })

  it('stores an invoice whose supplier is the one Nastavení has not finished', () => {
    // Nothing about the supplier is on the draft's own row, so it cannot stop one being
    // written — and the IBAN is fixed in Nastavení, not on this form.
    let incomplete = { ...settings, supplier: { ...settings.supplier, iban: '', name: '' } }

    assert.deepEqual(listInvoiceFormErrors(checkInvoiceForm(valuesOf(), incomplete)), [
      'V Nastavení v sekci Vystavování faktur vyplňte IBAN.',
      'V Nastavení v sekci Údaje spolku vyplňte název spolku.',
    ])
    assert.notEqual(buildInvoiceDraft(valuesOf(), incomplete), null)
  })

  it('refuses to issue without the association’s IČO and address, and names what is missing', () => {
    let blank = {
      ...settings,
      supplier: { ...settings.supplier, city: '', ico: '', street: '', zip: '' },
    }
    let noZip = { ...settings, supplier: { ...settings.supplier, zip: '' } }

    // Czech binds the one-letter conjunction to the next word with a no-break space.
    assert.deepEqual(listInvoiceFormErrors(checkInvoiceForm(valuesOf(), blank)), [
      'V Nastavení v sekci Údaje spolku vyplňte IČO, ulici a číslo, obec a\u00a0PSČ.',
    ])
    assert.deepEqual(listInvoiceFormErrors(checkInvoiceForm(valuesOf(), noZip)), [
      'V Nastavení v sekci Údaje spolku vyplňte PSČ.',
    ])
  })

  it('asks a member to turn to an administrator, who alone may open Settings', () => {
    let member = { isAdministrator: false }
    let told = (supplier: Partial<typeof settings.supplier>) =>
      listInvoiceFormErrors(
        checkInvoiceForm(
          valuesOf(),
          { ...settings, supplier: { ...settings.supplier, ...supplier } },
          member,
        ),
      ).map((text) => text.replaceAll('\u00a0', ' '))

    assert.deepEqual(told({ iban: '', name: '' }), [
      'Požádejte správce Fakturace o doplnění IBANu.',
      'Požádejte správce Fakturace o doplnění názvu spolku.',
    ])
    assert.deepEqual(told({ city: '', ico: '', street: '', zip: '' }), [
      'Požádejte správce Fakturace o doplnění těchto údajů: IČO, ulice a číslo, obec a PSČ.',
    ])
    assert.deepEqual(told({ city: '' }), ['Požádejte správce Fakturace o doplnění obce.'])
  })
})

/**
 * *„Souhrn jmenuje akt, který selhal"* (`Chybový stav pole`, 19. 8. 2026) — so the block above
 * the form counts what stopped the save and nothing else. Two functions state the same
 * conditions, and this is what stops them drifting: the count and the refusal have to agree
 * about every form, or the heading says three where the save fell over one.
 */
describe('listSaveBlockerProblems agrees with buildInvoiceDraft', () => {
  let forms: [string, InvoiceFormValues][] = [
    ['complete', valuesOf()],
    ['no issue date', valuesOf({ issueDate: '' })],
    ['unreadable due date', valuesOf({ dueDate: 'zítra' })],
    [
      'unreadable quantity',
      valuesOf({
        items: [{ description: 'Grafika', quantity: 'dva', unit: 'ks', unitPrice: '500' }],
      }),
    ],
    [
      'unreadable price',
      valuesOf({
        items: [{ description: 'Grafika', quantity: '1', unit: 'ks', unitPrice: '500 Kč' }],
      }),
    ],
    [
      'no description',
      valuesOf({ items: [{ description: '', quantity: '1', unit: 'ks', unitPrice: '5' }] }),
    ],
    [
      'no customer',
      valuesOf({
        customer: {
          city: '',
          identificationNumber: '',
          name: '',
          street: '',
          taxNumber: '',
          zip: '',
        },
      }),
    ],
    ['no items', valuesOf({ items: [] })],
    [
      'a blank row, which is dropped rather than reported',
      valuesOf({ items: [{ description: '', quantity: '1', unit: 'ks', unitPrice: '' }] }),
    ],
  ]

  for (let [name, values] of forms) {
    it(`says the same as the builder about: ${name}`, () => {
      assert.equal(
        listSaveBlockerProblems(values, settings).length > 0,
        buildInvoiceDraft(values, settings) === null,
        'one of them refuses this form and the other does not',
      )
    })
  }

  it('leaves out the errors that let the save through', () => {
    // The koncept saves; three things are still wrong with it and none of them is counted.
    let values = valuesOf({
      customer: {
        city: '',
        identificationNumber: '123',
        name: '',
        street: '',
        taxNumber: '',
        zip: '',
      },
      items: [{ description: '', quantity: '1', unit: 'ks', unitPrice: '500' }],
    })

    assert.notEqual(buildInvoiceDraft(values, settings), null)
    assert.deepEqual(listSaveBlockerProblems(values, settings), [])
    assert.ok(listInvoiceFormErrors(checkInvoiceForm(values, settings)).length >= 3)
  })

  it('names the row the way the summary does', () => {
    let values = valuesOf({
      items: [
        { description: 'Materiál na workshop', quantity: '1', unit: 'ks', unitPrice: '500 Kč' },
      ],
    })

    assert.deepEqual(listSaveBlockerProblems(values, settings), [
      {
        anchor: { column: 'unitPrice', index: 0, kind: 'item' },
        message: 'Cena za MJ u položky „Materiál na workshop“: Zadejte pouze číslo, bez měny.',
      },
    ])
  })
})

describe('listInvoiceFormErrors', () => {
  it('reads the fields down the screen, then the invoice as a whole', () => {
    let errors = checkInvoiceForm(
      valuesOf({
        customer: {
          city: '',
          identificationNumber: '123',
          name: '',
          street: '',
          taxNumber: '',
          zip: '',
        },
        items: [],
      }),
      settings,
    )

    assert.deepEqual(listInvoiceFormErrors(errors), [
      'Vyplňte název odběratele.',
      'IČO musí mít osm číslic.',
      'Faktura musí mít alespoň jednu položku.',
    ])
  })

  it('is empty for a form with nothing wrong with it', () => {
    assert.deepEqual(listInvoiceFormErrors(checkInvoiceForm(valuesOf(), settings)), [])
  })
})

describe('the customer proposes the payment method and the route', () => {
  let settings = createSeedSettings()
  let issueDate = Temporal.PlainDate.from('2026-08-10')

  it('takes both from the customer that was picked', () => {
    let values = createEmptyFormValues(
      issueDate,
      settings,
      customerOf({ delivery: 'in-person', payment: 'cash' }),
    )

    assert.equal(values.payment, 'cash')
    assert.equal(values.delivery, 'print')
  })

  // The customer knows three routes, the document two. Both of the ones that end in
  // paper have to arrive as `print`, or the main button names an act nobody performs.
  it('folds the post into printing, the same as handing it over', () => {
    for (let delivery of ['in-person', 'post'] as const) {
      assert.equal(
        createEmptyFormValues(issueDate, settings, customerOf({ delivery })).delivery,
        'print',
      )
    }
  })

  it('falls back to a transfer by e-mail when there is no customer yet', () => {
    let values = createEmptyFormValues(issueDate, settings)

    assert.equal(values.payment, 'bank')
    assert.equal(values.delivery, 'email')
  })

  it('carries both through the trip out to the preview and back', () => {
    let values = valuesOf({ delivery: 'print', payment: 'cash' })

    assert.deepEqual(readInvoiceForm(toFormData(values), DEFAULT_UNITS), values)
  })

  it('puts them on the draft it builds', () => {
    let draft = buildInvoiceDraft(valuesOf({ delivery: 'print', payment: 'card' }), settings)

    assert.equal(draft?.payment, 'card')
    assert.equal(draft?.delivery, 'print')
  })

  // Shared with the store, so a row written before the column existed still opens.
  it('reads a value it does not know as the common one', () => {
    let draft = buildInvoiceDraft(valuesOf({ delivery: 'pigeon', payment: 'barter' }), settings)

    assert.equal(draft?.payment, 'bank')
    assert.equal(draft?.delivery, 'email')
  })
})

describe('picking a customer on a form that is already open', () => {
  let settings = createSeedSettings()
  let issueDate = Temporal.PlainDate.from('2026-08-10')

  it('takes their standing preferences, rounding among them', () => {
    let picked = customerOf({
      delivery: 'in-person',
      dueDays: 30,
      payment: 'cash',
      rounding: 'crowns',
    })

    let values = applyPickedCustomer(valuesOf({ customerId: picked.id }), [picked])

    assert.equal(values.rounding, 'crowns')
    assert.equal(values.payment, 'cash')
    assert.equal(values.delivery, 'print')
    assert.equal(values.dueDays, '30')
  })

  /*
   * The two copies of this rule have to agree. A preference taken when the form opens and
   * left behind when a customer is picked bills whoever was picked first — and rounding is
   * the one nobody can catch, because it has no control on the form and shows only as the
   * shape of the block under the items.
   */
  it('leaves nothing behind that a fresh form for the same customer would take', () => {
    let picked = customerOf({ delivery: 'post', dueDays: 21, payment: 'card', rounding: 'tenths' })
    let fresh = createEmptyFormValues(issueDate, settings, picked)

    let applied = applyPickedCustomer(valuesOf({ customerId: picked.id }), [picked])

    for (let field of [
      'customer',
      'delivery',
      'deliveryEmail',
      'dueDays',
      'payment',
      'rounding',
    ] as const) {
      assert.deepEqual(applied[field], fresh[field], `${field} does not survive the pick`)
    }
  })

  /*
   * The block is taken whole, so that a party can never end up half one record and half
   * another. Something already standing in a field is not a reason to keep it — the
   * address the copy is sent to least of all, because it is the one field of the block
   * that nobody looks at again before the document leaves.
   */
  it('replaces a party typed by hand rather than filling in around it', () => {
    let picked = customerOf({
      city: 'Příkladov',
      email: 'fakturace@mesto.external.test',
      identificationNumber: '10000002',
      id: 'c9',
      name: 'Město Příklad',
      street: 'Náměstí 3',
      taxNumber: 'CZ10000002',
      zip: '000 12',
    })

    let values = applyPickedCustomer(valuesOf({ customerId: picked.id }), [picked])

    assert.deepEqual(values.customer, {
      city: picked.city,
      identificationNumber: picked.identificationNumber,
      name: picked.name,
      street: picked.street,
      taxNumber: picked.taxNumber,
      zip: picked.zip,
    })
    assert.equal(values.deliveryEmail, picked.email)
  })

  /*
   * The one-off party keeps what is on the form to be seen and changed, and loses the one
   * thing that is neither. Rounding held over from the customer picked a moment ago would
   * bill a party who agreed nothing by somebody else's agreement — the same leak as picking
   * one customer over another, and with no control through which to catch it.
   */
  it('drops the link and the rounding when the choice is the one-off party', () => {
    let values = applyPickedCustomer(
      valuesOf({ customerId: 'nobody', delivery: 'print', payment: 'cash', rounding: 'crowns' }),
      [],
    )

    assert.equal(values.customerId, '')
    assert.equal(values.rounding, 'none')
    assert.equal(values.payment, 'cash')
    assert.equal(values.delivery, 'print')
  })

  /* Whichever way a form arrives at having no customer, it bills the same. */
  it('rounds a one-off party the way a form opened without a customer does', () => {
    let fresh = createEmptyFormValues(issueDate, settings)
    let dropped = applyPickedCustomer(valuesOf({ customerId: 'nobody', rounding: 'tenths' }), [])

    assert.equal(dropped.rounding, fresh.rounding)
  })
})
