import type { PersonNames } from '@vednemesicnik/server-kit/person-names.server.ts'
import { formatDateTime } from '@vednemesicnik/server-kit/prague-time.ts'
import { PersonName } from '@vednemesicnik/ui/public/person-name/component.tsx'
import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import type { Customer } from '../../../domain/customer.ts'
import { isReadyToInvoice } from '../../../domain/customer.ts'
import { dayOf, formatDate } from '../../../domain/dates.ts'
import { documentHeading } from '../../../domain/document-name.ts'
import type {
  Invoice,
  InvoiceEvent,
  InvoiceEventKind,
  InvoiceSettlement,
  SendChannel,
} from '../../../domain/invoice.ts'
import {
  correctionAddendum,
  correctionDirection,
  correctionSize,
  dueDateOnDocument,
  invoiceState,
  sendChannelLabel,
  settlementOf,
} from '../../../domain/invoice.ts'
import { type Author, isSameAuthor } from '../../../domain/person.ts'
import {
  formatAmount,
  formatAmountWithCurrency,
  formatDifference,
  formatQuantity,
  formatSigned,
} from '../../../domain/public/money.ts'
import { SCHEDULER } from '../../../domain/recurrence.ts'
import { INVOICE_SPREADSHEET } from '../../../domain/spreadsheet-source.ts'
import { routes } from '../../../routes.ts'
import { authorName } from '../../../ui/author-name.ts'
import { DetailCardTitle } from '../../../ui/detail-card-title/component.tsx'
import { DetailCard } from '../../../ui/detail-card/component.tsx'
import { InternalNotePanel } from '../../../ui/internal-note.tsx'
import { invoiceActions, offersRemember, paymentQuestionHref } from '../../../ui/invoice-actions.ts'
import type { LayoutEditor } from '../../../ui/layout-editor.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { PrimaryActionButton } from '../../../ui/primary-action/component.tsx'
import { secondaryButton } from '../../../ui/public/button.ts'
import { footRule } from '../../../ui/public/divider/component.tsx'
import { DropdownActions } from '../../../ui/row-actions.tsx'
import { StatusChip } from '../../../ui/status-chip.tsx'
import { Band } from './band.tsx'
import { DocumentData } from './document-data.tsx'
import { DocumentVersions } from './document-versions.tsx'
import { InternalNoteFrame } from './internal-note-frame.tsx'
import { signerInHistory } from './signer-words.ts'
import {
  inlineLinkStyle,
  itemsTableStyle,
  lineTotalStyle,
  mutedStyle,
  numericStyle,
} from './styles.ts'

/* The gap is the card's own measure — `Navigace a hlášky → Karta` sets 18px between cards, and `7l`
   draws the column with it. It is not this stack's to choose. */
const stackStyle = css({ display: 'flex', flexDirection: 'column', gap: '18px' })

const totalsStyle = css({
  columnGap: '26px',
  display: 'grid',
  fontSize: 'var(--font-size-sm)',
  gridTemplateColumns: 'auto auto',
  justifyContent: 'end',
  lineHeight: 'var(--line-height-sm)',
  marginTop: '14px',
  rowGap: '6px',
  textAlign: 'end',
})

/* The rule that keeps an increase out of the invoice's sum: one line across both columns, so the
   gap between them does not break it. */
const apartRuleStyle = css({
  borderTop: '1px solid var(--color-divider)',
  gridColumn: '1 / -1',
})

const grandLabelStyle = css({
  alignSelf: 'center',
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-lg)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-lg)',
})

const grandValueStyle = css({
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-lg)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-lg)',
})

/* The timestamp gets a column of its own, so the eye runs down the dates and the sentences start
   on one line — which is what lets an entry carry a version and an address without wrapping into
   three. */
const historyStyle = css({
  columnGap: '18px',
  display: 'grid',
  fontSize: 'var(--font-size-xs)',
  gridTemplateColumns: '170px 1fr',
  lineHeight: 'var(--line-height-xs)',
  rowGap: '9px',

  '@media (max-width: 640px)': { gridTemplateColumns: 'minmax(0, 1fr)', rowGap: '3px' },
})

/* Not the `.num` class: that forbids wrapping, and a history line carries a timestamp, a name
   and a detail. No size of its own either — it sits inside `historyStyle`, which is `xs`, so the
   leading that goes with it is `xs`'s. */
const historyMetaStyle = css({
  color: 'var(--color-ink-soft)',
  fontVariantNumeric: 'tabular-nums',
  lineHeight: 'var(--line-height-xs)',
})

/* The edge above it is `footRule`'s, worn rather than drawn — this block is only what the
   sentence is set in. */
const historyFootStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

const actionsWrapStyle = css({ display: 'inline-flex' })

type HistoryEntry = {
  /**
   * Whether the line ends in whoever brought it about.
   *
   * The question every kind has to answer, and the reason this is a table rather than a
   * label: *je ten řádek čin, nebo důsledek?* An act names its actor — a person by full
   * name, a machine by its source. A consequence does not: its actor stands on the line of
   * the act it followed, in the same minute, and saying it twice would claim one act was
   * two.
   */
  actor: 'hidden' | 'shown'
  /** What stands between the version and the datum after it, when the line carries both. */
  afterVersion?: string
  /**
   * Impersonal, until the sentence names a subject of its own.
   *
   * *Vystaveno*, not *Vystavena*: the feminine agrees with `faktura`, and a corrective
   * document has a history too, so it would be the wrong gender on `ODD20260003`. Two sets
   * of strings by kind of document is the other way out, and the impersonal agrees with
   * nothing, so it is one set for all of them. Where the sentence does name its subject —
   * *Vytvořeno PDF*, *Koncept vytvořen* — it agrees with that instead.
   */
  sentence: string
  /** `bare` where the sentence has already said PDF and *verze 1 (PDF)* would say it twice. */
  version?: 'bare'
  /**
   * Where the figure goes when the entry carries one.
   *
   * `sentence` on the payment line, because there the subject of the sentence *is* the
   * payment — *Platba 45 000 Kč — převodem*. Anywhere else the money is one datum among
   * others and stands after the dash.
   */
  where?: 'sentence'
}

const HISTORY_ENTRIES: Record<InvoiceEvent['kind'], HistoryEntry> = {
  cancelled: { actor: 'shown', sentence: 'Stornováno' },
  created: { actor: 'shown', sentence: 'Koncept vytvořen' },
  documentVersioned: { actor: 'hidden', sentence: 'Vytvořeno PDF', version: 'bare' },
  edited: { actor: 'shown', sentence: 'Upraveno' },
  issued: { actor: 'shown', sentence: 'Vystaveno' },
  /* Not *Zaplaceno*: a payment that does not settle the document is a payment too, and
     *Zaplaceno — 4 000 Kč* would be a false sentence in a record that cannot be corrected.
     The subject is the payment, which outlives the act and has its own day and method.
     The verb sits on it rather than on the actor — *Zapsána platba* — because the money came
     from the customer and a person only wrote it down: a bare name here would say they paid.
     Agreeing with `platba` is also what keeps the actor a name and never a form, so nothing
     in the card has to know whether that person is a man or a woman. */
  paid: { actor: 'shown', sentence: 'Zapsána platba', where: 'sentence' },
  /* `Vystavení a historie → Historie`: the figure stands on the line once. When the amount itself moved,
     the event carries none and the pair in the detail names the payment instead. */
  'payment-edited': { actor: 'shown', sentence: 'Upravena platba', where: 'sentence' },
  'payment-removed': { actor: 'shown', sentence: 'Odebrána platba', where: 'sentence' },
  refiled: { actor: 'shown', sentence: 'Dokument vystaven znovu' },
  /* The figure is in the sentence, as it is on a payment — `7n` prints *Zapsáno vrácení
     45 000 Kč*. The verb sits on the refund rather than on the actor for the same reason it
     does there: the money went to the customer and a person only wrote it down. */
  refunded: { actor: 'shown', sentence: 'Zapsáno vrácení', where: 'sentence' },
  reminded: { actor: 'shown', sentence: 'Odeslána upomínka' },
  /* The participle agrees with the write-off, not with whoever undid it — `7f`. */
  restored: { actor: 'shown', sentence: 'Vrácen odpis' },
  returned: { actor: 'shown', sentence: 'Vráceno k opravě' },
  /* `na`, because the datum after the version is an address and `5c` writes it that way:
   *Odesláno — verze 1 (PDF) na ucetni@…*. */
  sent: { actor: 'shown', afterVersion: ' na ', sentence: 'Odesláno' },
  /* No verb: nobody but whoever is at the app can put a payment back among the unpaid, so
     the actor cannot be read as anybody else. */
  unpaid: { actor: 'shown', sentence: 'Vráceno mezi nezaplacené' },
  /* The adjective agrees with the sentence, so the impersonal moves it too — a document is
     `nedobytné`, an invoice was `nedobytná`. */
  'written-off': { actor: 'shown', sentence: 'Odepsáno jako nedobytné' },
}

/*
 * A machine is named by the source of the record, never by a name for the machine — the same
 * slot that holds *z bankovního výpisu*, and a prepositional phrase is at home in it.
 *
 * The instrumental would lie: a rule is stored text with a date and prices, and text issues
 * nothing. What issued the document was the scheduler, *according to* the rule — and the rule
 * is the thing the person can go and look at, on the customer's *Opakování* tab.
 *
 * A name for the machine itself would name nothing: no screen, tab or label carries one, so
 * a reader of the line would have nowhere to go and find out what it was.
 */
const SOURCE_NAMES: Record<string, string> = {
  [INVOICE_SPREADSHEET.name]: 'z původní tabulky faktur',
  [SCHEDULER.name]: 'podle pravidla opakování',
}

/** Whoever did it, or the source of what nobody did by hand. */
function actorOf(by: Author, personNames: PersonNames): RemixNode {
  let source = by.name === null ? undefined : SOURCE_NAMES[by.name]
  return source ?? <PersonName {...authorName(by, personNames)} />
}

/**
 * One history entry as the card sets it, in three zones and a fixed order:
 *
 *     ⟨sentence⟩ [— ⟨data⟩] [· ⟨actor⟩]
 *
 * **A mark opens the zone that follows it rather than standing between two things.** That is
 * the whole rule, and it is why the actor's mark never changes: an em dash opens the data, a
 * middle dot opens the actor, and neither can be read as the other. Written as a divider
 * instead, the dash meant *and now the data* on one line and *and now who* on the next, and
 * the reader could only tell from what came after it — which left the eye nothing to catch on
 * at the right edge of a column whose last field is always the same field.
 *
 * Either optional zone may be missing, and neither changes its mark because the other is
 * absent. *"Nikdy obojí"* therefore stops being a rule to remember and becomes a property of
 * the shape.
 */
/**
 * The history card's lines, newest first: the document's own events, and on an invoice one line
 * for each corrective document issued against it.
 *
 * Read off the corrective document rather than written onto the invoice: issuing one leaves the
 * invoice untouched, and the line is the invoice's only sign of it — `7j`, *„V historii faktury
 * je řádka Vystaven opravný doklad … s odkazem na doklad"*. The other way round there is no line:
 * the document names its invoice in its head and in *Údaje* (`7l`).
 */
function trailOf(
  invoice: Invoice,
  corrections: readonly Invoice[],
): { correction: Invoice | null; event: InvoiceEvent }[] {
  let own = invoice.history.map((event) => ({ correction: null, event }))
  let issued = corrections
    .filter((correction) => correction.corrects?.id === invoice.id)
    .flatMap((correction) => {
      let event = correction.history.find((candidate) => candidate.kind === 'issued')
      return event === undefined ? [] : [{ correction, event }]
    })

  return [...own, ...issued]
    .toSorted((left, right) => Temporal.Instant.compare(left.event.at, right.event.at))
    .reverse()
}

/** *Vystaven opravný doklad ODD20260003 — 45 000 Kč*, the number a way to the document. */
function correctionLine(correction: Invoice, issued: InvoiceEvent, personNames: PersonNames) {
  return {
    actor: actorOf(issued.by, personNames),
    sentence: (
      <>
        Vystaven opravný doklad{' '}
        <a href={routes.invoices.detail.href({ id: correction.id })} mix={inlineLinkStyle}>
          {correction.number}
        </a>
        {' — '}
        {formatAmountWithCurrency(correctionSize(correction))}
      </>
    ),
  }
}

function bottomLabel(bottom: InvoiceSettlement['bottom']): string {
  if (bottom.kind === 'refund-owed') return 'K vrácení odběrateli'
  if (bottom.kind === 'refunded') return `Vráceno ${formatDate(bottom.on)}`
  return 'Nezaplaceno'
}

/**
 * How a record somebody made by hand reads, against one the app performed.
 *
 * `8b` and `8c` give six sentences and one rule behind them: the verb follows the kind, the
 * channel follows the channel, and *e-mailem odjinud* is the one channel that has to say it is
 * not ours — an *Odesláno e-mailem* the app never sent would read as proof the customer has it.
 *
 * Paper handed across a desk is not sent: `5d` writes the handover as *Předáno osobně*, and the
 * wording follows the channel rather than the button that recorded it, so `8b`'s record reads
 * the same as the band's.
 */
function byHandSentence(kind: InvoiceEventKind, channel: SendChannel): string {
  if (channel === 'in-person') return kind === 'reminded' ? 'Upomenuto osobně' : 'Předáno osobně'
  let way = channel === 'email' ? 'e‑mailem odjinud' : sendChannelLabel(channel)

  return kind === 'reminded' ? `Upomenuto ${way}` : `Odesláno ${way}`
}

function historyLine(event: InvoiceEvent, personNames: PersonNames) {
  let entry = HISTORY_ENTRIES[event.kind]
  /*
   * The channel is folded into the sentence for a send and not for a reminder, which is the
   * shape this card has always had: *Odesláno e-mailem*, but plain *Odeslána upomínka*. The
   * reminder now carries a channel of its own — `recordReminder` takes one — and
   * saying it here would reword a line nobody asked to change.
   */
  let sentence =
    event.channel === null || event.kind !== 'sent'
      ? entry.sentence
      : `${entry.sentence} ${sendChannelLabel(event.channel)}`
  if (event.channel !== null && event.occurredOn !== null) {
    sentence = byHandSentence(event.kind, event.channel)
  } else if (event.kind === 'sent' && event.channel === 'in-person') {
    /* The band's *Předáno osobně*, which the app did watch happen and so carries no day. */
    sentence = 'Předáno osobně'
  }

  /*
   * The suffix that says nobody watched this happen — one wording for all three channels, because
   * what differs is how the record was made, not which way the paper went (`8b`). It names the day
   * only when the two differ: the row already leads with the day it was sent, and a second copy of
   * the same date would read as two events.
   *
   * A line of the old spreadsheet has a day and no such suffix: nobody wrote it down here, and its
   * actor says where it comes from.
   */
  if (event.occurredOn !== null && !isSameAuthor(event.by, INVOICE_SPREADSHEET)) {
    let wroteItDown = dayOf(event.at)
    sentence = event.occurredOn.equals(wroteItDown)
      ? `${sentence} — zaznamenáno ručně`
      : `${sentence} — zaznamenáno ručně ${formatDate(wroteItDown)}`
  }

  /* Its day is the one the money came on, while *Zapsána* speaks of the day somebody wrote it down. */
  if (event.kind === 'paid' && isSameAuthor(event.by, INVOICE_SPREADSHEET)) sentence = 'Platba'

  if (event.amount !== null && entry.where === 'sentence') {
    sentence = `${sentence} ${formatAmountWithCurrency(event.amount)}`
  }

  let data = []
  if (entry.where === undefined && event.amount !== null) {
    data.push(formatAmountWithCurrency(event.amount))
  }
  if (event.versionNumber !== null) {
    data.push(
      entry.version === 'bare'
        ? `verze ${event.versionNumber}`
        : `verze ${event.versionNumber} (PDF)`,
    )
  }
  if (event.detail !== '') data.push(event.detail)
  if (event.signer !== null) data.push(signerInHistory(event.signer))

  return {
    actor: entry.actor === 'hidden' ? null : actorOf(event.by, personNames),
    sentence:
      data.length === 0 ? sentence : `${sentence} — ${data.join(entry.afterVersion ?? ', ')}`,
  }
}

export type InvoiceDetailPageProps = {
  /** The corrective documents issued against this one — for *vrátit / doplatit* under its state. */
  corrections: readonly Invoice[]
  /** The stored customer this belongs to, when it is not a one-off party. */
  customer: Customer | null
  /** The dialog over the page, at an address of its own. */
  dialog?: RemixNode
  /**
   * Whether the filed document is handed over on arrival, because that is what brought the
   * reader here — `5d`'s *Vystavit a stáhnout PDF*.
   */
  downloadOnArrival?: boolean
  editor: LayoutEditor
  invoice: Invoice
  /** What still stands between this draft and its number — `9g`, announced before the act. */
  missing: readonly string[]
  /** Whom the history names. */
  personNames: PersonNames
  today: Temporal.PlainDate
}

/**
 * One invoice, and everything that can be done to it.
 *
 * This page — not the table — is the canonical place for the actions: *"the table is a shortcut,
 * not the only route"*. Every menu item on a row exists here in the open, which is what makes the
 * row's hidden menu acceptable for keyboard and touch.
 *
 * One column, in the order somebody arriving here needs it: the **band** carrying the one thing
 * the state is asking for, the **items** so the figures can be checked, the doklad's own
 * **data** as the middle plane — what the document claims — the **history** as the only place an
 * edit after issue is visible, and the **versions** when there is more than one. `7l` draws the
 * whole page in that column — the versions card opens a version's data, and a document does not
 * fit beside another one.
 *
 * The internal note is not among them: `7k` puts it in a popover off the head, since it is ours
 * and the customer never sees it.
 */
export function InvoiceDetailPage(handle: Handle<InvoiceDetailPageProps>) {
  return () => {
    let {
      dialog,
      corrections,
      customer,
      downloadOnArrival = false,
      editor,
      invoice,
      missing,
      personNames,
      today,
    } = handle.props

    let state = invoiceState(invoice, today)
    let isDecrease = correctionDirection(invoice) === 'decrease'
    let settlement = settlementOf(invoice, corrections)
    /* Off `series` and not off the state, because a cancelled corrective document is still a
       corrective document — the state reads `cancelled` there and the head would call it a
       faktura again. */
    let title =
      invoice.number === null ? 'Koncept faktury' : `${documentHeading(invoice)} ${invoice.number}`
    let actions = invoiceActions(invoice, today, 'detail')

    /* Whether the note belongs to this document at all. `Opravný doklad` says a minus document
       has none — *"interní poznámka patří k pohledávce, tedy k faktuře"* — and then the head
       draws no row either. Read off `invoiceActions` rather than decided here, so the two
       surfaces cannot disagree. */
    let hasInternalNote = actions.internalNote

    let subtitle = [
      invoice.customer.name,
      /* The document's own description, which on this surface is the grey line's to carry —
         the tag beside the heading gives it up for exactly this (`7m`). */
      invoice.corrects === null ? null : `k faktuře ${invoice.corrects.number}`,
      invoice.number === null ? null : `vystaveno ${formatDate(invoice.issueDate)}`,
      /*
       * The sheet's expression, not the stored date: `7c` makes the last part a citation
       * of the document, so a cash invoice reads `Při předání` in both places rather than
       * a header contradicting the PDF one click away.
       *
       * A corrective document has none at all to cite — `7j`: *„Doklad nemá splatnost,
       * variabilní symbol ani QR kód"* — and `Při předání` is what the citation would read
       * there, which is the one thing a document nobody pays must not say.
       */
      state === 'draft' || isDecrease ? null : `splatnost ${dueDateOnDocument(invoice)}`,
    ]
      .filter((part) => part !== null)
      .join(' · ')

    return (
      <Layout
        dialog={dialog}
        /*
          Three slots, in the design's order: "Náhled" on its own because it is the most
          frequent thing anybody wants here, then everything else behind one labelled
          dropdown, then the action the state is asking for. "Upravit" is not among
          them — it lives in the menu, where it drops out on its own once the invoice
          has been sent and editing stops being an option.

          It is not the menu's "Stáhnout PDF" under a second name. `7k`: *"Náhled se
          kreslí z dat, Stáhnout PDF vydá uložený soubor."* This one is drawn from the
          record and therefore works in every state; the file exists only from issuing.
        */
        actions={
          <>
            <a href={routes.invoices.preview.href({ id: invoice.id })} mix={secondaryButton}>
              Náhled
            </a>
            <span mix={actionsWrapStyle}>
              <DropdownActions groups={actions.menu} keepsEntry />
            </span>
            {hasInternalNote ? <InternalNotePanel invoice={invoice} /> : null}
            {actions.primary === null ? null : (
              <PrimaryActionButton
                action={actions.primary}
                keepsEntry
                remember={offersRemember(invoice.delivery, customer?.delivery ?? null)}
              />
            )}
          </>
        }
        breadcrumbs={[
          { href: routes.invoices.index.href(), label: 'Faktury vydané' },
          { label: invoice.number ?? 'Koncept' },
        ]}
        editor={editor}
        heading={title}
        headingAside={
          <StatusChip
            addendum={correctionAddendum(invoice, corrections)}
            hasDescription
            invoice={invoice}
            today={today}
          />
        }
        section="invoices"
        subtitle={subtitle}
        title={title}
        underSubtitle={hasInternalNote ? <InternalNoteFrame invoice={invoice} /> : null}
      >
        {/*
          `5d`'s *Vystavit a stáhnout PDF* — *„přidělí číslo a uloží soubor do počítače"*, and
          it ends *„Detail dokladu, stav K odeslání"*. Both halves at once need this frame: the
          file is served with `Content-Disposition: attachment`, so a browser saves it without
          navigating, and a redirect straight to it would leave the reader on the form they
          pressed the button from rather than on the doklad.

          Hidden and empty on purpose — the response is never rendered, only saved — and it
          needs no script, so the act completes with JavaScript off as well.
        */}
        {downloadOnArrival ? (
          <iframe
            hidden
            src={routes.invoices.document.href({ id: invoice.id })}
            title="Stahování dokladu"
          />
        ) : null}

        <Band
          isAddressMissing={customer !== null && !isReadyToInvoice(customer)}
          invoice={invoice}
          isAdministrator={editor?.isAdministrator === true}
          missing={missing}
          personNames={personNames}
          state={state}
          today={today}
        />

        <div mix={stackStyle}>
          <DetailCard>
            <DetailCardTitle>Položky</DetailCardTitle>
            <table mix={itemsTableStyle}>
              <thead>
                <tr>
                  <th>Popis</th>
                  {/*
                    One vocabulary across the app, as the design settled it: `j.` and
                    `Jednotka` are gone as second and third names for MJ. The unit itself
                    stays inside the quantity cell here — this is a read-only summary, not
                    the document, which gives MJ its own column.
                  */}
                  <th mix={numericStyle}>Množství</th>
                  <th mix={numericStyle}>Cena za MJ</th>
                  <th mix={numericStyle}>Celkem</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item) => (
                  <tr key={item.position}>
                    <td>{item.description}</td>
                    <td class="num" mix={numericStyle}>
                      {formatQuantity(item.quantity)} {item.unit}
                    </td>
                    <td class="num" mix={numericStyle}>
                      {formatSigned(item.unitPrice, formatAmount)}
                    </td>
                    <td class="num" mix={lineTotalStyle}>
                      {formatSigned(item.total, formatAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div mix={totalsStyle}>
              {invoice.refund === null ? null : (
                <>
                  {/* The day the money went back, beside the figure it was — `7n` puts it here
                      as a row and not as a second sum, the way `7f` stands *Odepsáno* over
                      *Nezaplaceno*. It is the one place on the doklad that carries the date. */}
                  <span>Vráceno {formatDate(invoice.refund.on)}</span>
                  <span class="num">{formatAmountWithCurrency(correctionSize(invoice))}</span>
                </>
              )}
              {isDecrease || !settlement.hasBreakdown ? (
                <>
                  {/* Nothing is payable on a decrease, so the invoice's own word for the sum
                      would be false on it — `7m` calls it what it is. */}
                  <span mix={grandLabelStyle}>{isDecrease ? 'Celkem k dobru' : 'K úhradě'}</span>
                  <span class="num" mix={grandValueStyle}>
                    {formatSigned(invoice.total, formatAmountWithCurrency)}
                  </span>
                </>
              ) : (
                <>
                  <span mix={mutedStyle}>K úhradě</span>
                  <span class="num">{formatAmountWithCurrency(invoice.total)}</span>
                  {/* Each payment's way to its own card is its label — `7h`, *„klikatelný je
                      popisek s datem, ne částka a ne celý řádek"*. The row already names the
                      payment by its date, so nothing is added to it but the link. */}
                  {settlement.payments.map((payment) => {
                    let href = paymentQuestionHref(invoice, payment, today)
                    let label = `Zaplaceno ${formatDate(payment.on)}`

                    return (
                      <>
                        <span mix={mutedStyle}>
                          {href === null ? (
                            label
                          ) : (
                            <a href={href} mix={inlineLinkStyle}>
                              {label}
                            </a>
                          )}
                        </span>
                        <span class="num">
                          {formatSigned(-payment.amount, formatAmountWithCurrency)}
                        </span>
                      </>
                    )
                  })}
                  {settlement.decreases.map((row) => (
                    <>
                      <span mix={mutedStyle}>Opravný doklad {row.number}</span>
                      <span class="num">{formatSigned(row.amount, formatAmountWithCurrency)}</span>
                    </>
                  ))}
                  <span mix={grandLabelStyle}>{bottomLabel(settlement.bottom)}</span>
                  <span class="num" mix={grandValueStyle}>
                    {formatAmountWithCurrency(settlement.bottom.amount)}
                  </span>
                </>
              )}
              {/* Under the column and apart from it: an increase is a receivable of its own, so
                  it is named here and never counted in the sum above (`7o`). The sign is kept —
                  it says what came on top of this invoice, only the sum is not carried out. */}
              {settlement.openIncreases.length === 0 ? null : <span mix={apartRuleStyle} />}
              {settlement.openIncreases.map((row) => (
                <>
                  <span>
                    <a href={routes.invoices.detail.href({ id: row.id })} mix={inlineLinkStyle}>
                      Opravný doklad {row.number}
                    </a>{' '}
                    <span mix={mutedStyle}>· nezaplacený</span>
                  </span>
                  <span class="num">{formatDifference(row.amount, formatAmountWithCurrency)}</span>
                </>
              ))}
            </div>
          </DetailCard>

          <DetailCard>
            <DetailCardTitle>Údaje</DetailCardTitle>
            <DocumentData customer={customer} invoice={invoice} />
          </DetailCard>

          <DetailCard>
            <DetailCardTitle>Historie</DetailCardTitle>
            <div mix={historyStyle}>
              {trailOf(invoice, corrections).map((entry, index) => {
                let line =
                  entry.correction === null
                    ? historyLine(entry.event, personNames)
                    : correctionLine(entry.correction, entry.event, personNames)

                return (
                  <>
                    {/*
                      `8b`: *„datum v hlavě řádku je datum odeslání, ne zápisu."* A record made by
                      hand leads with the day it was given, and that day has no time — printing
                      one would invent a minute nobody typed. Everything the app watched keeps its
                      timestamp, which is the whole of the rest of the trail.
                    */}
                    <span key={`${index}-at`} class="num" mix={historyMetaStyle}>
                      {entry.event.occurredOn === null
                        ? formatDateTime(entry.event.at)
                        : formatDate(entry.event.occurredOn)}
                    </span>
                    {/*
                      `7l` keeps the version in the sentence — "Odesláno — verze 1 (PDF)" —
                      because it answers "which document does the customer hold?", which is
                      what the line is for. It is text rather than a link: the version's own
                      data are two cards down, and a second way in would say they are
                      somewhere else.
                    */}
                    <span key={index}>
                      {line.sentence}
                      {line.actor === null ? (
                        ''
                      ) : (
                        <>
                          {' · '}
                          <span mix={historyMetaStyle}>{line.actor}</span>
                        </>
                      )}
                    </span>
                  </>
                )
              })}
            </div>
            {/*
              The one thing about this card that cannot be seen: the trail only ever grows.
              It stays true after a payment is taken back — *Vrátit mezi nezaplacené* drops
              the payments and leaves both events standing — which is why the sentence is
              about the history and never about the payments.
            */}
            <footer mix={[footRule, historyFootStyle]}>Záznamy nejde smazat.</footer>
          </DetailCard>

          <DocumentVersions invoice={invoice} />
        </div>
      </Layout>
    )
  }
}
