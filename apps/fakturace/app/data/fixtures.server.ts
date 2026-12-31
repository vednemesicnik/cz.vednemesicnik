import { TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'

import type { Customer } from '../domain/customer.ts'
import { toBillingParty, toInvoiceDelivery } from '../domain/customer.ts'
import { today } from '../domain/dates.ts'
import {
  createNumberLedger,
  formatDocumentNumber,
  ledgerKey,
  type NumberLedger,
} from '../domain/invoice-number.ts'
import type {
  Invoice,
  InvoiceDelivery,
  InvoiceEvent,
  InvoiceEventKind,
  InvoiceItem,
  InvoicePayment,
  IssuerLabel,
  IssuingParty,
  PaymentMethod,
  SendChannel,
  Settings,
} from '../domain/invoice.ts'
import {
  DEFAULT_ISSUER_LABEL,
  paymentMethodInSentence,
  sumItems,
  toIssuingParty,
} from '../domain/invoice.ts'
import { namedAuthor } from '../domain/person.ts'
import type { Hellers, Rounding } from '../domain/public/money.ts'
import { lineTotal } from '../domain/public/money.ts'
import { DEFAULT_UNITS } from '../domain/public/units.ts'
import type { RecurrencePlan } from '../domain/recurrence.ts'

/**
 * Dummy data for the beta.
 *
 * Dates are derived from a reference day rather than hard-coded, so the list keeps
 * showing every visual state — draft, awaiting sending, sent, overdue, paid,
 * cancelled — however long this runs. Tests that need determinism pass their own
 * reference date.
 *
 * What the seed is built to exercise, because each of these is a branch in the UI
 * that is otherwise only reachable by hand:
 *
 * - **a draft**, with no number at all, sorting above the numbered invoices;
 * - **an issued invoice nobody has sent**, the one row the overview highlights;
 * - **an overdue invoice with a reminder already against it**, so the status cell
 *   has both a day count and a reminder count to show;
 * - **a cancelled invoice**, which keeps its number;
 * - **a customer with no invoice ever** and **one missing its address**, which are
 *   the two empty shapes the customers list has to render;
 * - **a gap in the number sequence**, which is what the data looks like after an
 *   invoice was removed. The next number issued must not close it.
 */

/**
 * A row's ID the fixtures can name: the length and the shape of a real one, with a letter for what
 * it stands for (a customer, an invoice, a payment, a rule).
 */
export function fixedId(letter: 'c' | 'i' | 'p' | 'r', number: number): string {
  return `${letter}${String(number).padStart(23, '0')}`
}

/** That time of the day on Prague's clock. */
function inPragueAt(day: Temporal.PlainDate, hour: number, minute: number): Temporal.Instant {
  return day
    .toZonedDateTime({ plainTime: Temporal.PlainTime.from({ hour, minute }), timeZone: TIME_ZONE })
    .toInstant()
}

export type RepositoryState = {
  customers: Customer[]
  invoices: Invoice[]
  ledger: NumberLedger
  /** Standing orders, at most one per customer. */
  recurrences: RecurrencePlan[]
  settings: Settings
}

const ISSUED_BY = 'Eva Vzorová'
const AUTHOR = namedAuthor(ISSUED_BY)

/** Agrees with `ISSUED_BY`, which is the whole of what the field is for. */
const ISSUER_LABEL: IssuerLabel = 'Vystavila'

const SUPPLIER_IBAN = 'CZ3303000000000123456789'

export function createSeedSettings(): Settings {
  return {
    invoice: {
      dueDays: 14,
      /*
       * Only the sentence that says what this is about. `8b`: "Údaje k platbě, podpis a
       * patičku přidá k e-mailu šablona — nepište je do zprávy." The amount, the due
       * date and the QR line all have their own place in the message now, and a template
       * that repeated them would have the customer reading the same figure twice.
       */
      emailTemplate: `Dobrý den,

posíláme fakturu {cislo} za {predmet}. V příloze je PDF, níže údaje k platbě.`,
      footer: 'Děkujeme, že podporujete studentskou tvorbu.',
      qrOnInvoice: true,
      /*
       * The ordinary hyphen in `e-mail` is the rule, not an oversight of the sweep that
       * put U+2011 everywhere else. `9a` (11 Nastavení) draws the boundary: the non-breaking
       * hyphen is for strings the app writes and the user cannot touch. This is the first
       * version of a text that becomes theirs on the first edit, and they have no U+2011 on
       * the keyboard — a template with one hyphen unlike every sentence they add themselves
       * is a difference they cannot see, repeat, or keep.
       */
      reminderTemplate: `Dobrý den,

fakturu {cislo} na částku {castka} jsme zatím nedostali zaplacenou — splatnost byla {splatnost}. Možná zapadla, pro jistotu posíláme údaje znovu.

Pokud už platba odešla, berte prosím tento e-mail jako bezpředmětný.`,
      vatNote: 'Nejsme plátci DPH.',
    },
    signingPersonId: null,
    supplier: {
      accountNumber: '123456789/0300',
      city: 'Praha 5',
      email: 'fakturace@vednemesicnik.test',
      iban: SUPPLIER_IBAN,
      ico: '10000000',
      name: 'Vedneměsíčník, z. s.',
      registration:
        'Spolek zapsaný ve spolkovém rejstříku vedeném Městským soudem v Praze, oddíl L, vložka 10000.',
      street: 'Ukázková 1',
      web: 'vednemesicnik.test',
      zip: '000 10',
    },
    units: [...DEFAULT_UNITS],
  }
}

type CustomerDefaulted =
  | 'ccEmail'
  | 'contactName'
  | 'created'
  | 'delivery'
  | 'dueDays'
  | 'founder'
  | 'note'
  | 'payment'
  | 'phone'
  | 'rounding'
  | 'updated'

type CustomerSeed = Omit<Customer, 'archived' | CustomerDefaulted> &
  Partial<Pick<Customer, CustomerDefaulted>>

function buildCustomer(seed: CustomerSeed): Customer {
  return {
    archived: false,
    ccEmail: '',
    contactName: '',
    // No audit unless a fixture asks for one: the seed is not a record anybody typed, and
    // a *Založeno* line naming nobody would be the fixture inventing history.
    created: null,
    delivery: 'email',
    dueDays: null,
    founder: '',
    note: '',
    payment: 'bank',
    phone: '',
    rounding: 'none',
    updated: null,
    ...seed,
  }
}

function seedCustomers(): Customer[] {
  return [
    {
      city: 'Praha 1',
      email: 'ucetni@skola1.external.test',
      identificationNumber: '10000001',
      id: fixedId('c', 1),
      name: 'Gymnázium Příklad 1',
      phone: '+420 000 000 001',
      street: 'Příkladná 12',
      taxNumber: '',
      zip: '000 01',
    },
    {
      ccEmail: 'reditel@firma2.external.test',
      city: 'Praha 3',
      email: 'fakturace@firma2.external.test',
      identificationNumber: '10000002',
      id: fixedId('c', 2),
      name: 'Nakladatelství Příklad 2, s. r. o.',
      note: 'Fakturovat vždy po vydání čísla, ne dopředu.',
      street: 'Příkladná 2',
      taxNumber: 'CZ10000002',
      zip: '000 02',
    },
    {
      city: 'Příkladov',
      dueDays: 30,
      email: 'ekonomicke@knihovna3.external.test',
      identificationNumber: '10000008',
      id: fixedId('c', 3),
      name: 'Městská knihovna Příklad 3',
      note: 'Splatnost 30 dní dohodnuta rámcovou smlouvou.',
      street: 'Příkladná 1',
      taxNumber: 'CZ10000008',
      zip: '000 03',
    },
    {
      city: 'Praha 2',
      email: 'info@kavarna4.external.test',
      identificationNumber: '10000004',
      id: fixedId('c', 4),
      name: 'Kavárna Příklad 4, s. r. o.',
      street: 'Příkladná 2',
      taxNumber: '',
      zip: '000 04',
    },
    {
      city: 'Brno',
      email: 'spolek@spolek5.external.test',
      identificationNumber: '10000005',
      id: fixedId('c', 5),
      name: 'Spolek Příklad 5',
      street: 'Příkladná 50',
      taxNumber: '',
      zip: '000 05',
    },
    {
      city: 'Praha 4',
      email: 'hospodarka@skola6.external.test',
      founder: 'Zřizovatel Příklad',
      identificationNumber: '10000006',
      id: fixedId('c', 6),
      name: 'Základní škola Příklad 6',
      street: 'Příkladná 6',
      taxNumber: '',
      zip: '000 06',
    },
    /*
     * A private individual: no IČO, and that is complete, not missing. She is also the
     * one who pays cash at the counter and takes the paper with her, so her documents are
     * the branch `9d` case 10 describes: no QR code, no due date, and the sentence under
     * the total instead.
     */
    {
      city: 'Praha 6',
      delivery: 'in-person' as const,
      email: 'j.vzorova@external.test',
      identificationNumber: '',
      id: fixedId('c', 7),
      name: 'Jana Vzorová',
      payment: 'cash' as const,
      street: 'Příkladná 7',
      taxNumber: '',
      zip: '000 07',
    },
    // Half a record — the list tags it "Chybí údaje" and issuing is blocked.
    {
      city: '',
      email: 'centrum8@external.test',
      identificationNumber: '',
      id: fixedId('c', 8),
      name: 'Rodinné centrum Příklad 8',
      street: '',
      taxNumber: '',
      zip: '',
    },
  ].map(buildCustomer)
}

type ItemSeed = {
  description: string
  quantity: number
  unit: string
  unitPrice: number
}

function buildItems(seeds: ItemSeed[]): InvoiceItem[] {
  return seeds.map((seed, index) => {
    let unitPrice = Math.round(seed.unitPrice * 100)

    return {
      description: seed.description,
      position: index + 1,
      quantity: seed.quantity,
      total: lineTotal(seed.quantity, unitPrice),
      unit: seed.unit,
      unitPrice,
    }
  })
}

type InvoiceSeed = {
  cancelledDaysAgo?: number
  customerId: string
  /** Days before the reference date. Omitted for a draft, which has no real one. */
  issuedDaysAgo: number
  items: ItemSeed[]
  note?: string
  orderNumber?: string
  /** Both default to the customer's own, the way the form prefills them. */
  delivery?: InvoiceDelivery
  payment?: InvoicePayment
  rounding?: Rounding
  paidDaysAgo?: number
  reminders?: number
  sentDaysAgo?: number
  sentVia?: SendChannel
  /** Overrides the customer's address — the undelivered fixture uses a typo of it. */
  deliveryEmail?: string
  /** Hours after the send that the failure came back — see the undelivered fixture. */
  undeliveredAfterHours?: number
  undeliveredReason?: string
  sequence?: number
  status: Invoice['status']
  termDays?: number
  year?: number
}

/**
 * Reconstructs a plausible history from the seed's dates, so the history panel has
 * something real to show. Times are made up but ordered, which is all the panel
 * relies on.
 */
function buildHistory(
  seed: InvoiceSeed,
  reference: Temporal.PlainDate,
  number: string | null,
  deliveryEmail: string,
  payment: { amount: Hellers; method: PaymentMethod },
): InvoiceEvent[] {
  let events: {
    amount?: Hellers
    channel?: SendChannel
    day: number
    detail: string
    hour: number
    kind: InvoiceEventKind
  }[] = [{ day: seed.issuedDaysAgo, detail: '', hour: 10, kind: 'created' }]

  if (number !== null) {
    events.push({ day: seed.issuedDaysAgo, detail: '', hour: 11, kind: 'issued' })
  }

  if (seed.sentDaysAgo !== undefined) {
    let channel = seed.sentVia ?? 'email'
    events.push({
      channel,
      day: seed.sentDaysAgo,
      // Only an e-mail went to an address; post and a handover answer *komu* elsewhere.
      detail: channel === 'email' ? deliveryEmail : '',
      hour: 9,
      kind: 'sent',
    })
  }

  if (seed.paidDaysAgo !== undefined) {
    /* The same two data the real transition records, so the seeded card reads like a real
       one — *Zapsána platba 8 400 Kč — převodem* — and agrees with the payment row below. */
    events.push({
      amount: payment.amount,
      day: seed.paidDaysAgo,
      detail: paymentMethodInSentence(payment.method),
      hour: 8,
      kind: 'paid',
    })
  }

  if (seed.cancelledDaysAgo !== undefined) {
    events.push({
      day: seed.cancelledDaysAgo,
      detail: 'Vystavená na jiného odběratele',
      hour: 15,
      kind: 'cancelled',
    })
  }

  return events
    .sort((left, right) => right.day - left.day)
    .map((event) => ({
      amount: event.amount ?? null,
      at: inPragueAt(reference.subtract({ days: event.day }), event.hour, 24),
      by: AUTHOR,
      channel: event.channel ?? null,
      detail: event.detail,
      kind: event.kind,
      // Every seeded entry is one the app watched happen, so none carries a day of its own.
      occurredOn: null,
      signer: null,
      // The seeded history predates any render, so no entry points at a version.
      versionNumber: null,
    }))
}

function buildInvoice(
  seed: InvoiceSeed,
  index: number,
  reference: Temporal.PlainDate,
  customers: Customer[],
  issuer: IssuingParty,
): Invoice {
  let issueDate = reference.subtract({ days: seed.issuedDaysAgo })
  let items = buildItems(seed.items)
  let customer = customers.find((candidate) => candidate.id === seed.customerId)!
  let payment = seed.payment ?? customer.payment

  let number =
    seed.sequence === undefined
      ? null
      : formatDocumentNumber('invoice', seed.year ?? issueDate.year, seed.sequence)

  return {
    orderNumber: seed.orderNumber ?? '',
    delivery: seed.delivery ?? toInvoiceDelivery(customer.delivery),
    payment,
    rounding: seed.rounding ?? 'none',
    cancelledOn:
      seed.cancelledDaysAgo === undefined
        ? null
        : reference.subtract({ days: seed.cancelledDaysAgo }),
    corrects: null,
    actKey: null,
    customer: toBillingParty(customer),
    customerId: customer.id,
    deliveryEmail: seed.deliveryEmail ?? customer.email,
    dueDate: issueDate.add({ days: seed.termDays ?? customer.dueDays ?? 14 }),
    history: buildHistory(seed, reference, number, seed.deliveryEmail ?? customer.email, {
      amount: sumItems(items),
      method: payment,
    }),
    id: fixedId('i', index + 1),
    internalNote: '',
    issueDate,
    issuedBy: ISSUED_BY,
    issuer,
    // Only what has been issued carries a word, the way `applyIssue` stamps one: a draft
    // prints no strip, so a seeded one holding a form somebody chose would seed a state the
    // app cannot produce.
    issuerLabel: seed.status === 'draft' ? DEFAULT_ISSUER_LABEL : ISSUER_LABEL,
    items,
    note: seed.note ?? '',
    number,
    payments:
      seed.paidDaysAgo === undefined
        ? []
        : [
            {
              actKey: null,
              amount: sumItems(items),
              confirmed: true,
              id: fixedId('p', index + 1),
              // Money arrives the way the document asked for it, so a counter payment is
              // not recorded as a transfer nobody made.
              method: payment,
              on: reference.subtract({ days: seed.paidDaysAgo }),
            },
          ],
    recurrenceId: null,
    reminders: seed.reminders ?? 0,
    returnedForCorrection: null,
    series: 'invoice',
    printedOn: null,
    refund: null,
    writeOff: null,
    sentOn: seed.sentDaysAgo === undefined ? null : reference.subtract({ days: seed.sentDaysAgo }),
    undelivered:
      seed.undeliveredAfterHours === undefined || seed.sentDaysAgo === undefined
        ? null
        : {
            at: inPragueAt(
              reference.subtract({ days: seed.sentDaysAgo }),
              9 + seed.undeliveredAfterHours,
              6,
            ),
            reason: seed.undeliveredReason ?? 'adresa neexistuje',
          },
    sentVia: seed.sentDaysAgo === undefined ? null : (seed.sentVia ?? 'email'),
    status: seed.status,
    total: sumItems(items),
    // Seeds carry no rendered PDF: the fixtures describe documents, and a version only
    // exists once something actually filed one on Drive.
    versions: [],
  }
}

function invoiceSeeds(): InvoiceSeed[] {
  return [
    // Last year, so the year filter has something to switch to.
    {
      customerId: fixedId('c', 1),
      issuedDaysAgo: 320,
      items: [
        { description: 'Beseda o školním časopise', quantity: 1, unit: 'ks', unitPrice: 4200 },
      ],
      paidDaysAgo: 306,
      sentDaysAgo: 320,
      sequence: 4,
      status: 'sent',
      year: 2025,
    },

    // Paid, the ordinary case.
    {
      customerId: fixedId('c', 5),
      issuedDaysAgo: 180,
      items: [
        { description: 'Autorské čtení — honoráře', quantity: 3, unit: 'h', unitPrice: 1800 },
      ],
      paidDaysAgo: 168,
      sentDaysAgo: 180,
      sequence: 1,
      status: 'sent',
    },
    {
      customerId: fixedId('c', 2),
      issuedDaysAgo: 120,
      items: [
        { description: 'Redakční práce na sborníku', quantity: 22, unit: 'h', unitPrice: 450 },
        { description: 'Korektura', quantity: 1, unit: 'ks', unitPrice: 3800 },
      ],
      paidDaysAgo: 104,
      sentDaysAgo: 119,
      sequence: 2,
      status: 'sent',
    },

    // Cancelled, and the invoice that replaced it — 20260003 → 20260004.
    {
      cancelledDaysAgo: 84,
      customerId: fixedId('c', 4),
      issuedDaysAgo: 90,
      items: [
        { description: 'Pronájem prostor — záloha', quantity: 1, unit: 'ks', unitPrice: 6500 },
      ],
      note: 'Špatná částka, nahrazeno fakturou 20260004.',
      sentDaysAgo: 89,
      sequence: 3,
      status: 'cancelled',
    },
    {
      customerId: fixedId('c', 4),
      issuedDaysAgo: 84,
      items: [
        { description: 'Pronájem prostor — záloha', quantity: 1, unit: 'ks', unitPrice: 4000 },
      ],
      paidDaysAgo: 70,
      sentDaysAgo: 84,
      sequence: 4,
      status: 'sent',
    },

    // 20260005 is missing on purpose — see the note at the top of this file.

    // Overdue, with a reminder already sent.
    {
      customerId: fixedId('c', 6),
      issuedDaysAgo: 41,
      items: [
        { description: 'Přednáška o školních médiích', quantity: 1, unit: 'ks', unitPrice: 3500 },
      ],
      reminders: 1,
      sentDaysAgo: 41,
      sequence: 6,
      status: 'sent',
    },

    // Sent by post — the channel is the only thing that explains the missing e-mail.
    {
      customerId: fixedId('c', 3),
      issuedDaysAgo: 26,
      items: [
        { description: 'Literární večer — produkce', quantity: 1, unit: 'ks', unitPrice: 4200 },
        { description: 'Tisk programů', quantity: 200, unit: 'ks', unitPrice: 12 },
      ],
      sentDaysAgo: 24,
      sentVia: 'post',
      sequence: 7,
      status: 'sent',
      termDays: 30,
    },

    /*
     * The bounce. Sent by e-mail two days ago, the failure came back within the hour,
     * and nothing has been paid — which is what puts `Nedoručeno` on the row rather
     * than the amber or the countdown. `3c`: below the money, above being late.
     *
     * Its delivery address is deliberately somebody who no longer works there rather
     * than a typo — `ucetni@` on the right domain, which is the failure that actually
     * happens and the one the resend screen is there to fix.
     */
    {
      customerId: fixedId('c', 4),
      deliveryEmail: 'ucetni@kavarna4.external.test',
      issuedDaysAgo: 9,
      items: [
        {
          description: 'Přednáška o školních médiích — 8. A',
          quantity: 1,
          unit: 'ks',
          unitPrice: 3500,
        },
      ],
      sentDaysAgo: 2,
      sequence: 10,
      status: 'sent',
      undeliveredAfterHours: 1,
      undeliveredReason: 'adresa neexistuje',
    },

    // Sent and simply not due yet.
    {
      customerId: fixedId('c', 7),
      issuedDaysAgo: 6,
      items: [
        { description: 'Fotografie pro číslo 3/2026', quantity: 8, unit: 'ks', unitPrice: 350 },
      ],
      sentDaysAgo: 6,
      sequence: 8,
      status: 'sent',
    },

    // Issued and sitting there — the one row the overview highlights.
    {
      customerId: fixedId('c', 2),
      issuedDaysAgo: 3,
      items: [
        {
          description: 'Provozní náklady redakce, 1. pololetí 2026',
          quantity: 1,
          unit: 'ks',
          unitPrice: 18000,
        },
        { description: 'Vedení kroužku — 40 hodin', quantity: 40, unit: 'h', unitPrice: 450 },
      ],
      sequence: 9,
      status: 'issued',
    },

    /*
     * The one invoice that does not fit on a page — `27 Doklad` 6c, drawn there
     * as two sheets. A season billed session by session is how this association actually
     * reaches that length, and it is the only fixture that exercises what the preview
     * does past the first A4: the page seam, the frame's height, and a print that has to
     * come back as two pages rather than one clipped one.
     */
    {
      customerId: fixedId('c', 2),
      issuedDaysAgo: 13,
      items: [
        {
          description: 'Workshop tvůrčího psaní — 12. 1., 8. A',
          quantity: 3,
          unit: 'h',
          unitPrice: 850,
        },
        {
          description: 'Workshop tvůrčího psaní — 19. 1., 8. B',
          quantity: 3,
          unit: 'h',
          unitPrice: 850,
        },
        {
          description: 'Workshop tvůrčího psaní — 26. 1., 9. A',
          quantity: 3,
          unit: 'h',
          unitPrice: 850,
        },
        {
          description: 'Workshop tvůrčího psaní — 2. 2., 9. B',
          quantity: 3,
          unit: 'h',
          unitPrice: 850,
        },
        { description: 'Redakční seminář — 9. 2.', quantity: 4, unit: 'h', unitPrice: 900 },
        { description: 'Redakční seminář — 16. 2.', quantity: 4, unit: 'h', unitPrice: 900 },
        { description: 'Redakční seminář — 23. 2.', quantity: 4, unit: 'h', unitPrice: 900 },
        { description: 'Fotografický kurz — 1. 3.', quantity: 4, unit: 'h', unitPrice: 950 },
        { description: 'Fotografický kurz — 8. 3.', quantity: 4, unit: 'h', unitPrice: 950 },
        { description: 'Fotografický kurz — 15. 3.', quantity: 4, unit: 'h', unitPrice: 950 },
        {
          description: 'Konzultace nad sborníkem — 22. 3.',
          quantity: 2,
          unit: 'h',
          unitPrice: 900,
        },
        {
          description: 'Konzultace nad sborníkem — 29. 3.',
          quantity: 2,
          unit: 'h',
          unitPrice: 900,
        },
        { description: 'Příprava podkladů a osnov', quantity: 16, unit: 'h', unitPrice: 450 },
        { description: 'Korektura studentských textů', quantity: 24, unit: 'h', unitPrice: 450 },
        { description: 'Sazba sborníku', quantity: 1, unit: 'ks', unitPrice: 12000 },
        { description: 'Tisk sborníku', quantity: 300, unit: 'ks', unitPrice: 48 },
        { description: 'Doprava nákladu do školy', quantity: 1, unit: 'ks', unitPrice: 1200 },
        { description: 'Cestovné lektorů — pololetí', quantity: 1, unit: 'ks', unitPrice: 3400 },
      ],
      note: 'Fakturováno za celé pololetí podle rámcové smlouvy.',
      sentDaysAgo: 12,
      sequence: 11,
      status: 'sent',
      termDays: 30,
    },

    /*
     * The card half of `9d` case 10, which no other seed reaches: a counter payment on a
     * document that is not yet settled, so the sheet reads *se platí platební kartou* and
     * the covering e-mail carries the amount, the method and that sentence — nothing to
     * transfer to.
     */
    {
      customerId: fixedId('c', 4),
      issuedDaysAgo: 4,
      items: [
        {
          description: 'Autorské čtení pro hosty kavárny',
          quantity: 1,
          unit: 'ks',
          unitPrice: 2800,
        },
      ],
      payment: 'card',
      sentDaysAgo: 4,
      sequence: 12,
      status: 'sent',
    },

    /*
     * The same sentence in its other form. The money is already in hand, so the first slot
     * reads *byla zaplacena* — and pairing a counter payment with a settled total is the
     * only way to see that slot switch at all.
     */
    {
      customerId: fixedId('c', 7),
      issuedDaysAgo: 9,
      items: [
        {
          description: 'Rodinný workshop o školních médiích',
          quantity: 1,
          unit: 'ks',
          unitPrice: 1800,
        },
      ],
      paidDaysAgo: 9,
      payment: 'cash',
      sentDaysAgo: 9,
      sentVia: 'in-person',
      sequence: 13,
      status: 'sent',
    },

    // A draft: no number, nothing counted, free to change.
    {
      customerId: fixedId('c', 5),
      issuedDaysAgo: 0,
      items: [{ description: 'Workshop tvůrčího psaní', quantity: 1, unit: 'ks', unitPrice: 5400 }],
      status: 'draft',
    },
  ]
}

/**
 * Two standing orders, because the section has two shapes to render.
 *
 * The running one is the design's own example — a monthly plan on the 1st, its item
 * carrying `{mesic} {rok}`, ending after twelve invoices with some already behind it, so the
 * preview has both "zbývá" and "poslední" to show. The other is paused, which is the
 * state that only exists because the design refused to let switching off mean deleting.
 */
function seedRecurrences(reference: Temporal.PlainDate): RecurrencePlan[] {
  return [
    {
      created: null,
      customerId: fixedId('c', 6),
      end: { count: 12, kind: 'after-count' },
      ended: null,
      id: fixedId('r', 1),
      issued: 3,
      items: [
        {
          description: 'Vedení kroužku školních médií — {mesic} {rok}',
          position: 1,
          quantity: 1,
          unit: 'ks',
          unitPrice: 450000,
        },
      ],
      lastIssuedOn: reference.with({ day: 1 }),
      name: 'Vedení kroužku školních médií',
      // The design's own number, so the rule and the invoices it wrote agree on screen.
      orderNumber: 'OBJ‑2026‑114',
      outcome: 'issued',
      owesFrom: null,
      paused: null,
      period: 'monthly',
      startsOn: reference.with({ day: 1 }).subtract({ months: 3 }),
      updated: null,
      waitingSince: null,
    },
    {
      created: null,
      customerId: fixedId('c', 3),
      end: { kind: 'when-switched-off' },
      ended: null,
      id: fixedId('r', 2),
      issued: 2,
      items: [
        {
          description: 'Předplatné Vedneměsíčníku pro pobočky — {mesic} {rok}',
          position: 1,
          quantity: 6,
          unit: 'ks',
          unitPrice: 24000,
        },
      ],
      lastIssuedOn: reference.with({ day: 15 }).subtract({ months: 3 }),
      name: 'Předplatné Vedneměsíčníku pro pobočky',
      orderNumber: '',
      outcome: 'draft',
      owesFrom: null,
      paused: {
        at: inPragueAt(reference.subtract({ months: 3 }), 9, 40),
        by: AUTHOR,
      },
      period: 'quarterly',
      startsOn: reference.with({ day: 15 }).subtract({ months: 6 }),
      updated: null,
      waitingSince: null,
    },
  ]
}

/**
 * A fresh set of dummy data. Each call returns independent objects, so tests and
 * the running app never share mutable state.
 */
export function createSeedState(reference: Temporal.PlainDate = today()): RepositoryState {
  let customers = seedCustomers()
  let settings = createSeedSettings()
  // Every seeded invoice was "written" under these settings, so it carries them —
  // the same copy `createDraft` takes. Unsigned, because people start with none: nobody
  // has signed in to a fixture.
  let issuer = toIssuingParty(settings, null)
  let invoices = invoiceSeeds().map((seed, index) =>
    buildInvoice(seed, index, reference, customers, issuer),
  )

  return {
    customers,
    invoices,
    /*
     * The current year is seeded at 9 even though 20260005 is missing from the list.
     * That gap is the point: it is what the data looks like after an invoice was
     * removed, and the next number issued must be 0010, never 0005.
     */
    ledger: createNumberLedger([
      [ledgerKey('invoice', 2025), 4],
      [ledgerKey('invoice', reference.year), 9],
    ]),
    recurrences: seedRecurrences(reference),
    settings,
  }
}
