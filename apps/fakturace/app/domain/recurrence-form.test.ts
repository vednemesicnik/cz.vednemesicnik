import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import type { RecurrenceFormValues } from './recurrence-form.ts'
import { createSeedSettings } from '../data/fixtures.server.ts'
import type { Invoice, InvoiceDraft } from './invoice.ts'
import { previewInvoice, toIssuingParty } from './invoice.ts'
import {
  emptyRecurrenceFormValues,
  readRecurrenceForm,
  readSchedule,
  recurrenceFormValuesFromInvoice,
  recurrenceSources,
  toRecurrenceFormValues,
  validateRecurrenceForm,
} from './recurrence-form.ts'
import { MOST_ISSUES, type RecurrencePlan } from './recurrence.ts'

/**
 * The editor is the only way a standing order gets written, and what it writes runs
 * unattended for a year — so the rules that stop a nonsensical schedule from being saved
 * are worth more tests than the happy path.
 */

function valuesOf(overrides: Partial<RecurrenceFormValues> = {}): RecurrenceFormValues {
  return {
    endCount: '12',
    endKind: 'after-count',
    endOn: '',
    items: [
      {
        description: 'Vedení kroužku školních médií — {mesic} {rok}',
        quantity: '1',
        unit: 'ks',
        unitPrice: '8\u00a0400,00',
      },
    ],
    name: 'Vedení kroužku školních médií',
    orderNumber: 'OBJ‑2026‑114',
    outcome: 'issued',
    period: 'monthly',
    startsOn: '2026-08-01',
    ...overrides,
  }
}

function aPlan(overrides: Partial<RecurrencePlan> = {}): RecurrencePlan {
  return {
    created: null,
    customerId: 'c6',
    end: { count: 12, kind: 'after-count' },
    ended: null,
    id: 'r1',
    issued: 3,
    items: [
      {
        description: 'Vedení kroužku školních médií — {mesic} {rok}',
        position: 1,
        quantity: 1,
        unit: 'ks',
        unitPrice: 840000,
      },
    ],
    lastIssuedOn: Temporal.PlainDate.from('2026-10-01'),
    name: 'Vedení kroužku školních médií',
    orderNumber: 'OBJ‑2026‑114',
    outcome: 'issued',
    owesFrom: null,
    paused: null,
    period: 'monthly',
    startsOn: Temporal.PlainDate.from('2026-08-01'),
    updated: null,
    waitingSince: null,
    ...overrides,
  }
}

describe('readRecurrenceForm', () => {
  it('pairs item rows by document order', () => {
    let form = new FormData()
    form.set('name', 'Nájem sálu')
    form.set('period', 'quarterly')
    form.set('startsOn', '2025-10-05')
    form.set('outcome', 'draft')
    form.set('end.kind', 'when-switched-off')

    for (let row of [
      { description: 'Nájem sálu — {obdobi}', quantity: '1', unit: 'měs', unitPrice: '9000.00' },
      { description: 'Úklid', quantity: '3', unit: 'hod', unitPrice: '350.00' },
    ]) {
      form.append('item.description', row.description)
      form.append('item.quantity', row.quantity)
      form.append('item.unit', row.unit)
      form.append('item.unitPrice', row.unitPrice)
    }

    let values = readRecurrenceForm(form)

    assert.equal(values.name, 'Nájem sálu')
    assert.equal(values.period, 'quarterly')
    assert.equal(values.outcome, 'draft')
    assert.deepEqual(values.items, [
      { description: 'Nájem sálu — {obdobi}', quantity: '1', unit: 'měs', unitPrice: '9000.00' },
      { description: 'Úklid', quantity: '3', unit: 'hod', unitPrice: '350.00' },
    ])
  })

  it('gives an empty submission one blank row to type into', () => {
    assert.deepEqual(readRecurrenceForm(new FormData()).items, [
      { description: '', quantity: '1', unit: '', unitPrice: '' },
    ])
  })
})

describe('validateRecurrenceForm', () => {
  it('builds a draft the store can take as it is', () => {
    let result = validateRecurrenceForm(valuesOf())
    assert.ok(result.ok)

    assert.deepEqual(result.draft, {
      end: { count: 12, kind: 'after-count' },
      items: [
        {
          description: 'Vedení kroužku školních médií — {mesic} {rok}',
          position: 1,
          quantity: 1,
          unit: 'ks',
          unitPrice: 840000,
        },
      ],
      name: 'Vedení kroužku školních médií',
      orderNumber: 'OBJ‑2026‑114',
      outcome: 'issued',
      period: 'monthly',
      startsOn: Temporal.PlainDate.from('2026-08-01'),
    })
  })

  it('refuses a rule with no name', () => {
    let result = validateRecurrenceForm(valuesOf({ name: '' }))

    assert.ok(!result.ok)
    assert.match(result.errors.name ?? '', /název pravidla/)
  })

  it('refuses a period nobody chose', () => {
    let result = validateRecurrenceForm(valuesOf({ period: '' }))

    assert.ok(!result.ok)
    assert.match(result.errors.period ?? '', /četnost/)
  })

  it('refuses a made-up period', () => {
    let result = validateRecurrenceForm(valuesOf({ period: 'weekly' }))

    assert.ok(!result.ok)
    assert.notEqual(result.errors.period, undefined)
  })

  it('refuses a missing first issue — the anchor the whole schedule hangs off', () => {
    let result = validateRecurrenceForm(valuesOf({ startsOn: '' }))

    assert.ok(!result.ok)
    assert.match(result.errors.startsOn ?? '', /prvního vystavení/)
  })

  it('refuses an end date before the first issue', () => {
    let result = validateRecurrenceForm(
      valuesOf({ endKind: 'on-date', endOn: '2026-07-31', startsOn: '2026-08-01' }),
    )

    assert.ok(!result.ok)
    assert.match(result.errors.endOn ?? '', /nesmí předcházet/)
  })

  it('takes an end date on the first issue itself — one invoice, but a real plan', () => {
    let result = validateRecurrenceForm(
      valuesOf({ endKind: 'on-date', endOn: '2026-08-01', startsOn: '2026-08-01' }),
    )

    assert.ok(result.ok)
    assert.deepEqual(result.draft.end, {
      kind: 'on-date',
      on: Temporal.PlainDate.from('2026-08-01'),
    })
  })

  it('keeps every decimal of a quantity through the form', () => {
    let result = validateRecurrenceForm(
      valuesOf({
        items: [{ description: 'Tisk', quantity: '0,3333', unit: 'ks', unitPrice: '30000' }],
      }),
    )
    assert.ok(result.ok)
    let plan = { ...result.draft, orderNumber: '' } as RecurrencePlan

    assert.equal(toRecurrenceFormValues(plan).items[0]?.quantity, '0,3333')
  })

  it('refuses a count of zero', () => {
    let result = validateRecurrenceForm(valuesOf({ endCount: '0' }))

    assert.ok(!result.ok)
    assert.notEqual(result.errors.endCount, undefined)
  })

  it('refuses a count whose dates would take the server long to list', () => {
    assert.ok(validateRecurrenceForm(valuesOf({ endCount: String(MOST_ISSUES) })).ok)
    assert.ok(!validateRecurrenceForm(valuesOf({ endCount: '1000000000' })).ok)
  })

  it('refuses a fractional count', () => {
    let result = validateRecurrenceForm(valuesOf({ endCount: '2.5' }))

    assert.ok(!result.ok)
    assert.notEqual(result.errors.endCount, undefined)
  })

  /*
   * The design keeps all three endings on screen with the unchosen ones dimmed, so the
   * boxes beside them hold whatever was last typed. Judging a field nothing will read
   * would refuse a perfectly good rule.
   */
  it('ignores the boxes belonging to the endings that were not chosen', () => {
    let result = validateRecurrenceForm(
      valuesOf({ endCount: 'nesmysl', endKind: 'when-switched-off', endOn: 'taky nesmysl' }),
    )

    assert.ok(result.ok)
    assert.deepEqual(result.draft.end, { kind: 'when-switched-off' })
  })

  it('refuses a rule with nothing to bill', () => {
    let result = validateRecurrenceForm(valuesOf({ items: [] }))

    assert.ok(!result.ok)
    assert.equal(result.errors.allItems, tied`Přidejte alespoň jednu položku.`)
    assert.notEqual(result.errors.items[0]?.description, undefined)
  })

  it('drops a trailing blank row rather than complaining about it', () => {
    let result = validateRecurrenceForm(
      valuesOf({
        items: [
          { description: 'Nájem sálu', quantity: '1', unit: 'ks', unitPrice: '9000.00' },
          { description: '', quantity: '1', unit: 'ks', unitPrice: '' },
        ],
      }),
    )

    assert.ok(result.ok)
    assert.equal(result.draft.items.length, 1)
  })

  it('numbers the surviving rows from one', () => {
    let result = validateRecurrenceForm(
      valuesOf({
        items: [
          { description: 'První', quantity: '1', unit: 'ks', unitPrice: '100.00' },
          { description: '', quantity: '1', unit: 'ks', unitPrice: '' },
          { description: 'Druhá', quantity: '1', unit: 'ks', unitPrice: '200.00' },
        ],
      }),
    )

    assert.ok(result.ok)
    assert.deepEqual(
      result.draft.items.map((item) => item.position),
      [1, 2],
    )
  })

  it('reports a row error beside the row it came from', () => {
    let result = validateRecurrenceForm(
      valuesOf({
        items: [
          { description: 'Nájem sálu', quantity: '1', unit: 'ks', unitPrice: '9000.00' },
          { description: '', quantity: '2', unit: 'ks', unitPrice: '300.00' },
        ],
      }),
    )

    assert.ok(!result.ok)
    assert.deepEqual(result.errors.items[0], {})
    assert.notEqual(result.errors.items[1]?.description, undefined)
  })

  it('refuses a rule that would bill nothing at all', () => {
    let result = validateRecurrenceForm(
      valuesOf({
        items: [{ description: 'Zdarma', quantity: '1', unit: 'ks', unitPrice: '0' }],
      }),
    )

    assert.ok(!result.ok)
    assert.equal(result.errors.allItems, tied`Upravte položky tak, aby součet nebyl nulový.`)
  })

  it('keeps a draft-producing rule a draft', () => {
    let result = validateRecurrenceForm(valuesOf({ outcome: 'draft' }))

    assert.ok(result.ok)
    assert.equal(result.draft.outcome, 'draft')
  })

  it('treats anything but "draft" as an issued invoice — the design default', () => {
    let result = validateRecurrenceForm(valuesOf({ outcome: '' }))

    assert.ok(result.ok)
    assert.equal(result.draft.outcome, 'issued')
  })
})

const ISSUER = toIssuingParty(createSeedSettings(), null)

function anInvoice(
  overrides: Partial<InvoiceDraft> = {},
  number: string | null = '20260012',
): Invoice {
  return previewInvoice(
    {
      customer: {
        city: 'Brno',
        identificationNumber: '',
        name: 'ZŠ Příklad 11',
        street: '',
        taxNumber: '',
        zip: '',
      },
      customerId: 'c6',
      deliveryEmail: 'ucetni@skola11.external.test',
      dueDate: Temporal.PlainDate.from('2026-07-16'),
      issueDate: Temporal.PlainDate.from('2026-07-02'),
      items: [
        {
          description: 'Vedení kroužku — červen',
          position: 1,
          quantity: 1,
          total: 840000,
          unit: 'ks',
          unitPrice: 840000,
        },
      ],
      note: '',
      orderNumber: '',
      delivery: 'email' as const,
      payment: 'bank' as const,
      rounding: 'none' as const,
      ...overrides,
    },
    'Editor',
    ISSUER,
    number,
  )
}

describe('recurrenceFormValuesFromInvoice', () => {
  it('carries the lines across, prices and all', () => {
    assert.deepEqual(recurrenceFormValuesFromInvoice(anInvoice()).items, [
      {
        description: 'Vedení kroužku — červen',
        quantity: '1',
        unit: 'ks',
        unitPrice: '8\u00a0400,00',
      },
    ])
  })

  it('names the rule after its first line', () => {
    assert.equal(recurrenceFormValuesFromInvoice(anInvoice()).name, 'Vedení kroužku — červen')
  })

  it('falls back to the number when the first line has no description', () => {
    let invoice = anInvoice({
      items: [
        { description: '', position: 1, quantity: 1, total: 100, unit: 'ks', unitPrice: 100 },
      ],
    })

    assert.equal(recurrenceFormValuesFromInvoice(invoice).name, 'Opakování faktury 20260012')
  })

  /*
   * The two the design leaves blank on `1h`, and the reason it gives: *"Z faktury ji vyčíst
   * nelze"*. A document dated 2. 7. says nothing about which day of the month a rhythm
   * should hang off, so guessing one would be a schedule agreed to by not noticing it.
   */
  it('guesses neither the period nor the first issue', () => {
    let values = recurrenceFormValuesFromInvoice(anInvoice())

    assert.equal(values.period, '')
    assert.equal(values.startsOn, '')
    assert.ok(!validateRecurrenceForm(values).ok)
  })

  it('starts without an end, which is what the design has checked', () => {
    assert.equal(recurrenceFormValuesFromInvoice(anInvoice()).endKind, 'when-switched-off')
  })

  it('becomes a saveable rule once those two are answered', () => {
    let result = validateRecurrenceForm({
      ...recurrenceFormValuesFromInvoice(anInvoice()),
      period: 'monthly',
      startsOn: '2026-08-01',
    })

    assert.ok(result.ok)
    assert.equal(result.draft.items[0]?.unitPrice, 840000)
    assert.equal(result.draft.name, 'Vedení kroužku — červen')
  })
})

describe('recurrenceSources', () => {
  /* *"Storna a koncepty se nenabízejí"* — a rule standing on either would inherit content
     that never applied to anybody. */
  it('offers neither a draft nor a cancelled invoice', () => {
    let issued = anInvoice()
    let draft = anInvoice({}, null)
    let cancelled = { ...anInvoice(), status: 'cancelled' as const }

    assert.deepEqual(
      recurrenceSources([draft, cancelled, issued]).map((invoice) => invoice.status),
      ['issued'],
    )
  })

  it('offers no corrective document, whose lines take back what another one billed', () => {
    assert.deepEqual(recurrenceSources([{ ...anInvoice(), series: 'correction' }]), [])
  })

  it('offers a sent invoice, which is an issued one that left the building', () => {
    let sent = { ...anInvoice(), status: 'sent' as const }

    assert.equal(recurrenceSources([sent]).length, 1)
  })

  it('puts the newest first — the one the empty state offers by name', () => {
    let older = anInvoice({ issueDate: Temporal.PlainDate.from('2025-09-03') })
    let newer = anInvoice({ issueDate: Temporal.PlainDate.from('2026-07-02') })

    assert.deepEqual(
      recurrenceSources([older, newer]).map((invoice) => invoice.issueDate.toString()),
      ['2026-07-02', '2025-09-03'],
    )
  })
})

describe('readSchedule', () => {
  it('reads the three answers the calendar is made of', () => {
    assert.deepEqual(readSchedule(valuesOf()), {
      end: { count: 12, kind: 'after-count' },
      period: 'monthly',
      startsOn: Temporal.PlainDate.from('2026-08-01'),
    })
  })

  /*
   * The reason this is not `validateRecurrenceForm`: the editor prints the schedule under
   * the controls that decide it, and clearing a field the calendar never reads must not
   * take the dates off the screen with it.
   */
  it('still answers when fields the calendar never reads are empty', () => {
    assert.notEqual(readSchedule(valuesOf({ items: [], name: '' })), null)
  })

  it('has no answer without a period', () => {
    assert.equal(readSchedule(valuesOf({ period: '' })), null)
  })

  it('has no answer without a first issue', () => {
    assert.equal(readSchedule(valuesOf({ startsOn: '' })), null)
  })

  it('has no answer while the chosen ending is unusable', () => {
    assert.equal(readSchedule(valuesOf({ endKind: 'on-date', endOn: '' })), null)
  })
})

describe('toRecurrenceFormValues', () => {
  it('fills the form from a saved rule', () => {
    assert.deepEqual(toRecurrenceFormValues(aPlan()), valuesOf())
  })

  it('round-trips a saved rule back into the same draft', () => {
    let plan = aPlan()
    let result = validateRecurrenceForm(toRecurrenceFormValues(plan))

    assert.ok(result.ok)
    // Built by subtraction rather than listed out, so a field added to the plan has to be
    // carried by the form or this fails — which is the whole point of the round trip.
    let stored: (keyof RecurrencePlan)[] = [
      'created',
      'customerId',
      'ended',
      'id',
      'issued',
      'lastIssuedOn',
      'owesFrom',
      'paused',
      'updated',
      'waitingSince',
    ]
    let expected = Object.fromEntries(
      Object.entries(plan).filter(([key]) => !stored.includes(key as keyof RecurrencePlan)),
    )

    assert.deepEqual(result.draft, expected)
  })

  it('carries the end date out and back', () => {
    let plan = aPlan({ end: { kind: 'on-date', on: Temporal.PlainDate.from('2027-03-31') } })
    let values = toRecurrenceFormValues(plan)

    assert.equal(values.endKind, 'on-date')
    assert.equal(values.endOn, '2027-03-31')

    let result = validateRecurrenceForm(values)
    assert.ok(result.ok)
    assert.deepEqual(result.draft.end, plan.end)
  })
})

describe('emptyRecurrenceFormValues', () => {
  /*
   * The two the design leaves blank on `1h`, and the reason: they cannot be read off an
   * invoice, and a schedule nobody chose is one somebody agreed to by not noticing it.
   */
  it('guesses neither the period nor the first issue', () => {
    let values = emptyRecurrenceFormValues('ks')

    assert.equal(values.period, '')
    assert.equal(values.startsOn, '')
  })

  it('does not validate as it stands', () => {
    assert.ok(!validateRecurrenceForm(emptyRecurrenceFormValues('ks')).ok)
  })
})

describe('validateRecurrenceForm on numbers that are not numbers', () => {
  /*
   * The same rule as the invoice form, and it bites harder here: a rule that reads a
   * price of zero because somebody typed "8 400 Kč" writes that zero onto every invoice
   * it issues for a year, unattended.
   */
  it('refuses a price it cannot read, rather than planning to bill nothing', () => {
    let result = validateRecurrenceForm(
      valuesOf({
        items: [
          { description: 'Vedení kroužku', quantity: '1', unit: 'ks', unitPrice: '8 400 Kč' },
        ],
      }),
    )

    assert.equal(result.ok, false)
    assert.equal(
      result.ok === false ? result.errors.items[0]?.unitPrice : null,
      // Shared with the invoice's table: one sentence, because it is one question.
      'Zadejte pouze číslo, bez měny.',
    )
  })

  it('keeps taking the Czech form of a number', () => {
    let result = validateRecurrenceForm(
      valuesOf({
        items: [
          { description: 'Vedení kroužku', quantity: '1', unit: 'ks', unitPrice: '8 400,50' },
        ],
      }),
    )

    assert.equal(result.ok, true)
  })
})
