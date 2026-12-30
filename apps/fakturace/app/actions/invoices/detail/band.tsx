import type { PersonNames } from '@vednemesicnik/server-kit/person-names.server.ts'
import { PersonName } from '@vednemesicnik/ui/public/person-name/component.tsx'
import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { daysBetween, formatDate } from '../../../domain/dates.ts'
import type { Invoice, InvoiceState } from '../../../domain/invoice.ts'
import {
  awaitsHandover,
  hasDueDateOnDocument,
  isPaidInPerson,
  offersPaidHandover,
} from '../../../domain/invoice.ts'
import { routes } from '../../../routes.ts'
import { authorName } from '../../../ui/author-name.ts'
import { CsrfField } from '../../../ui/csrf-field.tsx'
import {
  alarmBandStyle,
  bandListStyle,
  bandStyle,
  bandTitleStyle,
} from '../../../ui/public/band-style.ts'
import { secondaryButton } from '../../../ui/public/button.ts'
import { days, errors as errorCount } from '../../../ui/public/plurals.ts'
import { SplitAction } from '../../../ui/public/split-action-island.tsx'
import { signerInBand, signerWithoutAddress } from './signer-words.ts'

const warningBandStyle = css({
  background: 'var(--color-warn-fill)',
  color: 'var(--color-warn-ink)',
})

const bandBodyStyle = css({
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  marginTop: '3px',
  opacity: 0.85,
})

const bandActionStyle = css({ marginLeft: 'auto', whiteSpace: 'nowrap' })

/**
 * The band's second way out, under its button — `7c`, 22 Sep 2026.
 *
 * *Předáno osobně* is said at the moment it happens and takes today; a handover somebody is
 * writing down afterwards needs a day, and that lives on `8b`. The rule was settled on 14 Sep —
 * *jeden stisk = dnešek; jiný den = `8b`* — and until now nothing on the screen pointed at its
 * second half, so the only way there was a menu item named after sending an e-mail.
 *
 * A link and not a third button: the state's primary is *Vytisknout* and the band's act its
 * secondary, and a third control would turn the band into a crossroads.
 */
const bandAsideStyle = css({
  display: 'flex',
  justifyContent: 'flex-end',
  marginTop: '6px',

  '& > a': {
    color: 'var(--color-ink-soft)',
    fontSize: 'var(--font-size-2xs)',
    lineHeight: 'var(--line-height-2xs)',
  },
})

/* The fill of the Nedobytná tag beside the heading, so the card reads as that state's and as
   nothing to act on — `7f` draws it on charcoal-100 with the body in muted ink. */
const quietBandStyle = css({
  background: 'var(--color-neutral-100)',
  color: 'var(--color-text)',
})

/* Its own block rather than `bandBodyStyle` plus a colour: that one dims by opacity, and
   two blocks setting one property rank by which the page inserted first. */
const quietBodyStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  marginTop: '3px',
})

type BandProps = {
  invoice: Invoice
  /** Whether the customer's record lacks what a document has to print. */
  isAddressMissing: boolean
  /** Whether the reader may choose who signs for the association. */
  isAdministrator: boolean
  /** What still stands between this draft and its number. Empty for anything else. */
  missing: readonly string[]
  personNames: PersonNames
  state: InvoiceState
  today: Temporal.PlainDate
}

/**
 * The one thing the state is asking for, or nothing at all.
 *
 * The bands stand in the order `Odběratel 1t` fixes for the stack: a **blocking** state first,
 * then money, then the plan. Amber means it is waiting on us; red means either something we
 * tried did not work or something has to be filled in before the act can succeed. "Paid" and
 * "cancelled" get no band — the design is firm that an informational band is noise, and the
 * tag beside the heading already says it.
 *
 * *Nedobytná* is the one grey card, because its tag cannot say it: the document stands with its
 * full amount while nothing counts it, and without the card that state has no explanation on the
 * screen (`7f`). It says why and who, what the document still is, and that a payment undoes it.
 */
export function Band(handle: Handle<BandProps>) {
  return () => {
    let { invoice, isAddressMissing, isAdministrator, missing, personNames, state, today } =
      handle.props

    /*
     * `Zpětná vazba 9g`: the screen *"ohlásí předem vše, co ví z dat (chybějící adresa, prázdná
     * faktura, storno)"*, and a refusal is drawn as *"banner na překreslené obrazovce"* — so
     * a draft says what stands in its way before anybody presses `Vystavit`, rather than
     * only afterwards. Shaped like `Odběratel 1t`, which is the same case on the other
     * record: what is missing, what it blocks, and the way to go and fix it.
     */
    if (missing.length > 0) {
      /* A rule that met the missing address and could not sign either: both reasons in one band. */
      let [created] = invoice.history
      let refused = created !== undefined && created.detail !== '' ? created.signer : null
      let isAddressAlone = isAddressMissing && missing.length === 1
      return (
        <div mix={[bandStyle, alarmBandStyle]}>
          <div>
            <div
              mix={bandTitleStyle}
            >{`Fakturu nelze vystavit — ${errorCount(missing.length)}`}</div>
            {refused !== null && isAddressAlone ? (
              <div mix={bandBodyStyle}>{signerWithoutAddress(refused)}</div>
            ) : (
              <ul mix={bandListStyle}>
                {missing.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}
          </div>
          <a
            href={routes.invoices.edit.href({ id: invoice.id })}
            mix={[secondaryButton, bandActionStyle]}
          >
            Upravit
          </a>
        </div>
      )
    }

    if (state === 'draft') {
      let [created] = invoice.history
      let reason = created === undefined ? null : signerInBand(created)
      if (reason === null) return null

      return (
        <div mix={[bandStyle, warningBandStyle]}>
          <div>
            <div mix={bandTitleStyle}>Pravidlo opakování fakturu nevystavilo</div>
            <div mix={bandBodyStyle}>{reason}</div>
          </div>
          {/* A member has no button here: what they can do is the head's own _Vystavit_. */}
          {isAdministrator ? (
            <a
              href={routes.settings.signatures.askSignatory.href()}
              mix={[secondaryButton, bandActionStyle]}
              data-rmx-document
            >
              Vybrat podepisujícího
            </a>
          ) : null}
        </div>
      )
    }

    if (awaitsHandover(invoice)) return <HandoverBand invoice={invoice} />

    if (state === 'issued') {
      /*
        The band is here for its action, and the sentence is here to say why today. A term
        only runs where the document names one — `7c`: *"nic neběží, faktura jen není v ruce"* —
        so an invoice settled at the counter keeps the heading and loses the countdown rather
        than counting down to a date it does not print.

        The heading names the record that is missing, not what the customer holds: the app cannot
        see a drawer, and the sentence under it allows the document left another way (`7c`, after
        the copywriter, 14 Sep 2026). Paper counts nothing until the handover is recorded, so its
        sentence says only that the date stays — recorded late, the invoice is overdue at once.
      */
      let isPaper = invoice.delivery === 'print'
      let remaining =
        hasDueDateOnDocument(invoice) && !isPaper ? daysBetween(today, invoice.dueDate) : null

      return (
        <div mix={[bandStyle, warningBandStyle]}>
          <div>
            <div mix={bandTitleStyle}>Faktura je vystavená, odeslání není zaznamenané</div>
            <div mix={bandBodyStyle}>
              {isPaper ? (
                <>
                  {hasDueDateOnDocument(invoice)
                    ? `Datum splatnosti zůstává ${formatDate(invoice.dueDate)}. `
                    : null}
                  Pokud už byl doklad předán nebo odeslán poštou, zaznamenejte to.
                </>
              ) : (
                <>
                  {remaining === null
                    ? null
                    : `Splatnost už běží — ${remaining <= 0 ? 'je dnes' : `zbývá ${days(remaining)}`}. `}
                  Pokud odchází mimo aplikaci, zaznamenejte to, aby na ní nezůstalo upozornění.
                </>
              )}
            </div>
          </div>
          {/* A way to the record on `8b`, where the route and the day are chosen. A button that
              wrote one route itself would put *poštou* in a history that cannot be corrected on
              paper somebody took across a desk. No ellipsis: it leads to a screen, not a card.

              `?action=record` opens that screen in the branch which performs this act — the band
              names it, so the screen has it (`8b`, 21 Sep 2026). */}
          <a
            href={`${routes.invoices.compose.href({ id: invoice.id })}?action=record`}
            mix={[secondaryButton, bandActionStyle]}
          >
            Označit jako odeslanou mimo aplikaci
          </a>
        </div>
      )
    }

    if (state === 'uncollectible' && invoice.writeOff !== null) {
      /* The actor is a bare name, as in history: `07 Vystavení a historie` → *Historie*, *„konatel je údaj,
         nikdy podmět"* — a verb beside it would have to agree with the person. */
      let by = invoice.history.findLast((event) => event.kind === 'written-off')?.by

      return (
        <div mix={[bandStyle, quietBandStyle]}>
          <div>
            <div mix={bandTitleStyle}>Pohledávka je odepsaná jako nedobytná</div>
            <div mix={quietBodyStyle}>
              {invoice.writeOff.reason}
              {by === undefined ? null : (
                <>
                  {' · '}
                  <PersonName {...authorName(by, personNames)} />
                </>
              )}
              . Doklad platí dál — nepočítá se do nezaplacených ani do upomínek. Pokud peníze
              přijdou, zapište platbu a odpis se sám vrátí.
            </div>
          </div>
        </div>
      )
    }

    if (state === 'overdue') {
      let late = days(daysBetween(invoice.dueDate, today))

      return (
        <div mix={[bandStyle, alarmBandStyle]}>
          <div>
            <div mix={bandTitleStyle}>Po splatnosti {late}</div>
            {/*
              No button: unlike the issued band, whose action differs from the head's,
              the only thing to do here is send a reminder — and that is already the
              page's primary. The band states the problem; the head answers it.
            */}
            <div mix={bandBodyStyle}>
              {invoice.reminders === 0
                ? 'Zatím není zaznamenaná žádná upomínka.'
                : `Upomínek odesláno: ${invoice.reminders}.`}
            </div>
          </div>
        </div>
      )
    }

    return null
  }
}

/** The arrow half's name — the panel has no visible one. */
const HANDOVER_VARIANTS_LABEL = 'Další varianty předání'

/* `7c`: one act, one parameter — the payment — so it is the split button's to carry
   (`Řádek tabulky → Rozdělené tlačítko`: *„Pod šipkou stojí jen varianty téhož aktu"*). */
const HANDOVER_ROWS = [
  { label: 'Předáno osobně a zaplaceno', value: 'yes' },
  { label: 'Předáno osobně', note: '— bez platby', value: 'no' },
]

/**
 * The band after printing: the paper went to the print dialog, and the app waits to be told it was
 * handed over.
 *
 * Its heading names the missing record rather than the print, which the app never sees — a
 * cancelled dialog would otherwise read as a confirmed print (`7c`, after the copywriter). It asks
 * and never moves the state itself, and it cannot be hidden: a control that dismissed the one
 * reminder of undelivered paper would change what the screen says without recording anything. It
 * yields to *Předáno osobně*, or to a send recorded another way on `8b`; both move the status.
 *
 * Drawn on the detail in place of the issued band and on the preview under the bar (`6d`), where
 * the person stands after closing the print dialog. Its act is secondary on both: the head above
 * it keeps *Vytisknout* as the screen's one primary (`Vystavení a historie → Pruh stavu dokladu`: *„Akce
 * pruhu je vždy secondary"*).
 *
 * Where the money changes hands at the handover — cash or card — the sentence about the term goes
 * (`7c`) and the act splits: paid is the usual case, and *bez platby* stands under the arrow for the
 * customer who pays later, because the button sees the payment method and not the money.
 */
export function HandoverBand(handle: Handle<{ invoice: Invoice }>) {
  return () => {
    let { invoice } = handle.props

    return (
      <div mix={[bandStyle, warningBandStyle]}>
        <div>
          <div mix={bandTitleStyle}>Předání dokladu není zaznamenané</div>
          {isPaidInPerson(invoice) ? null : (
            <div mix={bandBodyStyle}>
              {`Až doklad předáte, zaznamenejte to — datum splatnosti zůstává ${formatDate(invoice.dueDate)}.`}
            </div>
          )}
        </div>
        <div mix={bandActionStyle}>
          {/* Answers `toDetail`: on the doklad that is the page the band stands on, so the entry is
            replaced rather than pushed and the reader keeps their place, as a press on the
            doklad's other acts is. */}
          <form
            action={routes.invoices.send.href({ id: invoice.id })}
            method="post"
            data-rmx-history="replace"
            data-rmx-reset-scroll="false"
          >
            <CsrfField />
            <input name="intent" type="hidden" value="record" />
            <input name="handover" type="hidden" value="yes" />
            <input name="via" type="hidden" value="in-person" />
            {offersPaidHandover(invoice) ? (
              <SplitAction
                field="paid"
                menuLabel={HANDOVER_VARIANTS_LABEL}
                tone="secondary"
                variants={HANDOVER_ROWS}
              />
            ) : (
              <button mix={secondaryButton} type="submit">
                Předáno osobně
              </button>
            )}
          </form>
          {/* In both shapes of the band, the paid-at-handover one included: the fact that is
            missing is the same in each (`7c`). */}
          <div mix={bandAsideStyle}>
            <a href={`${routes.invoices.compose.href({ id: invoice.id })}?action=record`}>
              Odešla jinak nebo dřív
            </a>
          </div>
        </div>
      </div>
    )
  }
}
