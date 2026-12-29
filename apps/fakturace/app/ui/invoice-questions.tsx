import { css } from 'remix/component'

import type { Invoice, Payment } from '../domain/invoice.ts'
import { formatDate } from '../domain/dates.ts'
import {
  amountOutstanding,
  confirmedPayments,
  correctionSize,
  isSettled,
  outstandingAmount,
  PAYMENT_METHODS,
  paymentMethodLabel,
  settledTotal,
  WRITE_OFF_REASONS,
} from '../domain/invoice.ts'
import { formatAmount, formatAmountWithCurrency } from '../domain/public/money.ts'
import { routes } from '../routes.ts'
import { fieldErrorStyle, fieldHintStyle, selectStyle } from './field.tsx'
import { inputStyle } from './public/input-style.ts'
import type { Question } from './public/question.ts'

const dialogFieldStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
  marginBottom: '16px',
})

/** The quiet label above a small field. */
const fieldLabelStyle = css({
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const choiceStyle = css({
  alignItems: 'center',
  display: 'flex',
  fontSize: 'var(--font-size-xs)',
  gap: '8px',
  lineHeight: 'var(--line-height-xs)',
})

/**
 * A narrow field and the fact standing beside it — the third of `9g`'s three positions.
 *
 * **The field's shape puts it here, not the sentence's length.** `9g` reserves this position
 * for a *narrow* field — a date, an amount, a select — and holds it *„a to i pro jednu krátkou
 * větu"*: a short sentence in the label row would be pushed *above* the box, while the column
 * lets it stand at the box's own height. Length only decides anything inside the wide variant.
 *
 * `7e` draws the pair as `170px 1fr`, and *„zarovnaný dolů"* is `align-items: end` — the fact's
 * **last** line is the one that pairs with the box, not its first.
 *
 * The row carries the gap to the next field, which is why the field inside it is
 * `fieldColumnStyle` and not `dialogFieldStyle`. A margin belongs to the box `align-items`
 * aligns, so a field bringing its own would hang above the fact by exactly that much. The 16px
 * between the columns is drawn; the 6px between the box and a refusal under it is what every
 * other field in this card puts there.
 */
const factRowStyle = css({
  alignItems: 'end',
  display: 'grid',
  gap: '6px 16px',
  gridTemplateColumns: '170px 1fr',
  marginBottom: '16px',
})

/** A field inside `factRowStyle`, where the row and not the field spaces one from the next. */
const fieldColumnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
})

/**
 * The fact in its own column, a step under the field in both size and ink.
 *
 * `7e` sets a size on the fact and none on the label beside it: somebody scanning the card is
 * looking for the **field**, so what stands next to it has to be readable without competing.
 */
const factColumnStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: 0,
})

/**
 * A refusal under a field that has a fact beside it, on the row's whole width.
 *
 * `9g`: *„Věta stojí pod prvkem, dokud prvek začíná na levém okraji svého bloku."* It does, and
 * only the width the sentence may run to changes. The same call `rowErrorStyle` makes for the
 * items table, for the same reason: *„Vyplňte datum odpisu ve tvaru dd.mm.rrrr."* does not fit
 * 170px, and a sentence wrapping inside the field's column would grow it and take the fact's
 * bottom alignment down with it.
 */
const refusalAcrossRowStyle = css({ gridColumn: '1 / -1' })

const amountInputStyle = css({ marginLeft: '4px', maxWidth: '140px' })

/** A state's name inside a fact, in full ink against the fact's quieter one, as `7g` draws it. */
const stateNameStyle = css({ color: 'var(--color-text)' })

/**
 * The controls a refusal may be addressed to, per act.
 *
 * `9g`'s test is about the **card** and not the data — *„odmítnutí, které mluví o poli, jež
 * karta nemá, je pro člověka v kartě stav dokladu, i kdyby je server vydal jako chybu pole"* —
 * so what the card draws has to be written down somewhere the server can read. `Question.fields`
 * is a node, and a node cannot be asked what names are inside it.
 *
 * *Stornovat* and *Smazat koncept* are absent because they ask nothing: every refusal of theirs
 * is the state of the doklad. *Kolik přišlo* is absent on purpose — a sentence stands under
 * *a control*, and a group of two radios has no single one to stand under. *Způsob platby* is
 * absent because nothing refuses it: a value the server does not know falls back to a transfer.
 *
 * *Vystavit opravný doklad* left on 12 Sep 2026 with the act itself. Its screen keeps the same
 * list of its own — `actions/invoices/credit-note-page.tsx` — because the list belongs wherever
 * the controls are drawn.
 */
export const ADDRESSABLE_FIELDS: Record<string, readonly string[]> = {
  'edit-payment': ['amount', 'paidOn'],
  'mark-paid': ['amount', 'paidOn'],
  refund: ['refundedOn'],
  return: ['reason', 'returnedOn'],
  'write-off': ['customReason', 'reason', 'writtenOffOn'],
}

/**
 * What a refusal names, when it names anything.
 *
 * `submitted` rides along because the two arrive together: a card comes back only after an
 * answer was refused, and it comes back with that answer still in it.
 */
export type Refusal = {
  /** The control the sentence stands under, or null when it is about the document itself. */
  field: string | null
  message: string
  /** What the person typed, so the card does not take their work with it. */
  submitted: FormData
}

/**
 * Whether a refusal naming this control is one the act's card could fix.
 *
 * `9g`'s test — *„spravilo by to pole, které karta má?"* — and the answer decides the shape:
 * yes is a sentence under that control with the pair of buttons standing, no is the banner over
 * the question with the confirm gone.
 */
export function questionAddresses(action: string, field: string | null): boolean {
  return field !== null && (ADDRESSABLE_FIELDS[action]?.includes(field) ?? false)
}

/**
 * What pairs a control with the sentence under it.
 *
 * One question is drawn at a time — the card is modal and the page is a page — so the field's
 * own name is unique in the document and no instance counter is needed. Same argument as
 * `QUESTION_TITLE_ID`, which the card and its title are paired by.
 */
function problemId(field: string): string {
  return `question-problem-${field}`
}

/**
 * What pairs a control with the standing fact about it — where the value ends up.
 *
 * `9g`, row *U pole*: a fact about the consequence is not a hint, so an error never replaces it
 * and it never enters the *výměnný slot* — the row under the control, which belongs to the hint
 * and the error sentence between them. It parks in one of three places instead, and these are
 * the first: one short sentence in the label, after the field's name.
 *
 * **It is the label's sibling, not its child.** A `<label>` is the accessible name, and a name
 * is read out at every pass over the field and again at every correction; the consequence
 * belongs to the description instead. Visually the two are still one line.
 */
function factId(field: string): string {
  return `question-fact-${field}`
}

/** What pairs a control with the hint in its výměnný slot, which a refusal takes over. */
function hintId(field: string): string {
  return `question-hint-${field}`
}

/** Both, when there is a refusal — the error first, because it is what has to be acted on. */
function describes(field: string, problem: string | undefined): string {
  return problem === undefined ? factId(field) : `${problemId(field)} ${factId(field)}`
}

/** What a card's controls read off the refusal it came back with, when it came back with one. */
function readRefusal(refusal: Refusal | undefined) {
  return {
    /**
     * The sentence this control carries, when the refusal is the one naming it.
     *
     * Undefined is the ordinary case and the one every attribute is written against: the control
     * is neither invalid nor focused, and nothing stands under it.
     */
    saying: (name: string): string | undefined =>
      refusal !== undefined && refusal.field === name ? refusal.message : undefined,
    /** What this field carries now: what was typed, or the value the question opens with. */
    typed: (name: string, fallback: string): string =>
      refusal === undefined ? fallback : String(refusal.submitted.get(name) ?? fallback),
  }
}

/**
 * `7g`'s card, in both of its modes: recording money that arrived, and correcting one payment
 * already written — `editing` is that payment.
 *
 * One card and not two, because `10a` refuses two drawings of one question: *„dvě podoby jedné
 * otázky by měly dva titulky, dvě sady polí a rozešly by se"*. The fields are the same three; the
 * title, the sentence about what is owed and the confirm change, because each of them says
 * something false about a correction.
 */
function paymentCard(
  invoice: Invoice,
  today: Temporal.PlainDate,
  refusal: Refusal | undefined,
  editing: Payment | null,
): Question {
  let id = invoice.id
  let { saying, typed } = readRefusal(refusal)

  /* What *Celá částka* offers: what is still owed, and in edit mode what would be owed without
     the payment being edited — counted with it, a single payment would offer nothing. */
  let owed =
    editing === null
      ? amountOutstanding(invoice)
      : outstandingAmount(
          invoice.total,
          invoice.payments.filter((payment) => payment.id !== editing.id),
        )
  let hasPayments = invoice.payments.length > 0
  /* Pre-filled from the payment rather than the document. The amount lands on *Celá částka*
     only when that is what the payment was; anything else is typed out under *Jiná částka*. */
  let isWholeAmount = editing === null || editing.amount === owed
  /* The genitive — a payment *of* the invoice — where every other title names the document
     as its object, which is what `named` is declined for. */
  let ofInvoice = invoice.number === null ? 'konceptu' : `faktury ${invoice.number}`
  let amountSays = saying('amount')
  let paidOnSays = saying('paidOn')

  return {
    children:
      editing === null ? (
        <>
          {hasPayments
            ? `Z ${formatAmountWithCurrency(invoice.total)} zbývá ${formatAmountWithCurrency(owed)}.`
            : `Faktura je na ${formatAmountWithCurrency(invoice.total)}.`}{' '}
          Zápis platby jde vzít zpět, proto se nic neopisuje ani nepotvrzuje dvakrát.
        </>
      ) : (
        <>
          Faktura je na {formatAmountWithCurrency(invoice.total)}. Bez téhle platby zbývá{' '}
          {formatAmountWithCurrency(owed)}. Úprava i odebrání jdou vzít zpět, proto se nic neopisuje
          ani nepotvrzuje dvakrát.
        </>
      ),
    /* *Označit zaplacenou* would be false on a correction of a payment already made. */
    confirmLabel: editing === null ? 'Označit zaplacenou' : 'Uložit platbu',
    counterAct:
      editing === null
        ? undefined
        : {
            label: 'Odebrat platbu',
            post: routes.invoices.removePayment.href({ id, paymentId: editing.id }),
          },
    fields: (
      <>
        {/* The month and never the year: the date decides where the money is counted, and no
            date moves an invoice between the yearly lists, which go by the day it was issued. */}
        <div mix={factRowStyle}>
          <div mix={fieldColumnStyle}>
            <label mix={fieldLabelStyle} for="dialog-paid-on">
              Datum platby
            </label>
            <input
              aria-describedby={describes('paidOn', paidOnSays)}
              aria-invalid={paidOnSays === undefined ? undefined : 'true'}
              autofocus={paidOnSays !== undefined}
              class="num"
              id="dialog-paid-on"
              max={today.toString()}
              mix={inputStyle}
              name="paidOn"
              required
              type="date"
              value={typed('paidOn', (editing?.on ?? today).toString())}
            />
          </div>
          <p id={factId('paidOn')} mix={factColumnStyle}>
            Určuje měsíc, ve kterém se platba počítá jako zaplacená.
          </p>
          {paidOnSays === undefined ? null : (
            <span id={problemId('paidOn')} mix={[fieldErrorStyle, refusalAcrossRowStyle]}>
              {paidOnSays}
            </span>
          )}
        </div>

        {/*
          Two radios rather than a field that reveals another: nothing here
          runs in the browser, so a hidden input could not be shown. The
          server reads which one is set and ignores the box unless it is
          "Jiná částka".
        */}
        <div mix={dialogFieldStyle}>
          <span mix={fieldLabelStyle}>Kolik přišlo</span>
          <label mix={choiceStyle}>
            <input
              checked={typed('amountChoice', isWholeAmount ? 'full' : 'other') === 'full'}
              name="amountChoice"
              type="radio"
              value="full"
            />
            Celá částka — {formatAmountWithCurrency(owed)}
          </label>
          {/* The box is the label's sibling and not its child: a `<label>` names one control,
              and one wrapped around a second would make a click into the box a vote for the
              choice beside it. The row is what holds them on one line. */}
          <div mix={choiceStyle}>
            <label mix={choiceStyle}>
              <input
                checked={typed('amountChoice', isWholeAmount ? 'full' : 'other') === 'other'}
                name="amountChoice"
                type="radio"
                value="other"
              />
              Jiná částka
            </label>
            <input
              class="num"
              aria-describedby={amountSays === undefined ? undefined : problemId('amount')}
              aria-invalid={amountSays === undefined ? undefined : 'true'}
              aria-label="Jiná částka"
              autofocus={amountSays !== undefined}
              mix={[inputStyle, amountInputStyle]}
              name="amount"
              placeholder={formatAmount(owed)}
              type="text"
              value={typed(
                'amount',
                editing === null || isWholeAmount ? '' : formatAmount(editing.amount),
              )}
            />
          </div>

          {/*
            Under the group, and that is the rule rather than this row's exception. `9g`,
            since 5 Sep 2026: *„Věta stojí pod prvkem, dokud prvek začíná na levém okraji
            svého bloku; když ne, spadne na okraj bloku a to, co přestala ukazovat pozice,
            dopoví slovy."* The box starts where the radio has already put it, so the
            sentence falls to the column's edge and names the value instead — *Zadejte
            částku platby*. An indent measured off the radio and the words beside it is
            refused outright: no token holds that sum and it moves with the typeface.

            Focus and `aria-describedby` still point at the box, so nothing about the
            announcement follows the sentence to the group.
          */}
          {amountSays === undefined ? null : (
            <span id={problemId('amount')} mix={fieldErrorStyle}>
              {amountSays}
            </span>
          )}
        </div>

        {/* The fact is about the amount and stands beside the method, as `7g` draws it: the
            amount's own row runs the card's whole width and has no column to give. */}
        <div mix={factRowStyle}>
          <div mix={fieldColumnStyle}>
            <label mix={fieldLabelStyle} for="dialog-payment-method">
              Způsob platby
            </label>
            {/*
              `paymentMethod` and never `method`, which is the obvious name and the one
              that breaks the form. A control's name becomes a property of the `<form>`,
              shadowing `form.method` — and that is what the client runtime reads to
              decide how to submit an intercepted navigation. It would get this select
              instead of the string `post`, throw inside its own submit listener, and drop
              the dialog back to a document POST without anything saying so.
            */}
            <select
              aria-describedby={factId('paymentMethod')}
              id="dialog-payment-method"
              mix={selectStyle}
              name="paymentMethod"
            >
              {PAYMENT_METHODS.map((method) => (
                <option
                  key={method}
                  selected={typed('paymentMethod', editing?.method ?? 'bank') === method}
                  value={method}
                >
                  {paymentMethodLabel(method)}
                </option>
              ))}
            </select>
          </div>
          <p id={factId('paymentMethod')} mix={factColumnStyle}>
            Když zapíšete méně, doklad dostane stav <span mix={stateNameStyle}>Částečně</span> a
            zbytek zůstane v nezaplacených. Víc než k úhradě je{' '}
            <span mix={stateNameStyle}>Přeplaceno</span>.
          </p>
        </div>
      </>
    ),
    post:
      editing === null
        ? routes.invoices.markPaid.href({ id })
        : routes.invoices.editPayment.href({ id, paymentId: editing.id }),
    title:
      editing !== null
        ? `Upravit platbu ${ofInvoice}`
        : hasPayments
          ? `Zapsat další platbu ${ofInvoice}`
          : `Zapsat platbu ${ofInvoice}`,
  }
}

/**
 * The question one payment asks — `7g`'s card in its edit mode, at the payment's own address.
 *
 * Not one of `questionFor`'s names: a payment is the subject here, not the invoice, and the
 * address says which one (`10a`, *Platba je předmět*).
 */
export function paymentQuestion(
  invoice: Invoice,
  payment: Payment,
  today: Temporal.PlainDate,
  refusal?: Refusal,
): Question {
  return paymentCard(invoice, today, refusal, payment)
}

/** The last sentence of the settled invoice's storno card, the same whatever was paid. */
const CORRECTION_INSTEAD =
  'Částku faktury lze změnit bez odebrání plateb volbou „Vystavit opravný doklad“ v menu dokladu.'

/**
 * *Stornovat…* on a settled invoice: the refusal said before anything is pressed, with the one act
 * after which the storno goes through.
 *
 * `9h`, *Zaplacenou fakturu nelze stornovat rovnou* — a storno would leave the recorded money
 * standing on no document. The footer keeps the two buttons `Navigace a hlášky → Dialog` allows a card
 * that refuses: the way out and one substitute. The corrective document is a different decision
 * with its own door in the menu, so the paragraph names it and nothing here leads to it.
 *
 * The number of payments decides the grammatical number, not the state: a single payment over the
 * total is `Přeplaceno` and still one payment. The date goes with a single payment only, because
 * two dates in a sentence about one decision are a list rather than a fact.
 */
function settledCancelQuestion(invoice: Invoice): Question {
  if (invoice.series === 'correction') return settledCorrectionCancelQuestion(invoice)

  let payments = confirmedPayments(invoice.payments)
  let [only] = payments

  return {
    children:
      payments.length === 1 && only !== undefined ? (
        <>
          U faktury je zapsaná platba {formatAmountWithCurrency(only.amount)} přijatá{' '}
          {formatDate(only.on)}. Storno by ji nechalo bez dokladu. Vrácením mezi nezaplacené se
          platba odebere z faktury, ale zůstane v historii; poté znovu zvolte „Stornovat…“ v menu
          dokladu. {CORRECTION_INSTEAD}
        </>
      ) : (
        <>
          U faktury jsou zapsané platby v celkové výši{' '}
          {formatAmountWithCurrency(settledTotal(invoice.payments))}. Storno by je nechalo bez
          dokladu. Vrácením mezi nezaplacené se všechny platby odeberou z faktury, ale zůstanou v
          historii; poté znovu zvolte „Stornovat…“ v menu dokladu. {CORRECTION_INSTEAD}
        </>
      ),
    confirmLabel: 'Vrátit mezi nezaplacené',
    crumb: 'Stornovat',
    post: routes.invoices.markUnpaid.href({ id: invoice.id }),
    title: `Faktura ${invoice.number} je zaplacená`,
  }
}

/**
 * The same refusal on a corrective document that raises the invoice, in words of its own.
 *
 * The title says what cannot happen rather than *je zaplacený*, which would sit beside the shared
 * `Zaplacená` tag in the other gender. Nothing points to a further correction: its menu has none,
 * because one is issued from the invoice (`7j`). The history is promised the figure taken back and
 * nothing more — each payment keeps its line there, but the day it was received does not survive.
 */
function settledCorrectionCancelQuestion(invoice: Invoice): Question {
  let payments = confirmedPayments(invoice.payments)
  let [only] = payments

  return {
    children: (
      <>
        {payments.length === 1 && only !== undefined
          ? `U tohoto opravného dokladu je zapsaná platba ${formatAmountWithCurrency(only.amount)} přijatá ${formatDate(only.on)}.`
          : `U tohoto opravného dokladu jsou zapsané platby v celkové výši ${formatAmountWithCurrency(settledTotal(invoice.payments))}.`}{' '}
        Před stornem je nutné odebrat všechny platby. Volba „Vrátit mezi nezaplacené“ je odebere a
        zapíše odebranou částku do historie. Poté znovu zvolte „Stornovat…“ v menu opravného
        dokladu.
      </>
    ),
    confirmLabel: 'Vrátit mezi nezaplacené',
    crumb: 'Stornovat',
    post: routes.invoices.markUnpaid.href({ id: invoice.id }),
    title: `Opravný doklad ${invoice.number} nelze stornovat`,
  }
}

/**
 * The question an act asks, or nothing when the name is not one of ours.
 *
 * Each one is the confirmation an ellipsis in the menu already promised, and the wording follows
 * the design: the title asks a question naming the document, the body says what will happen, and
 * only an irreversible answer is red.
 *
 * **Words and no surface**, because the same question is asked on two. `Seznam faktur - akce v seznamu 3g`:
 * *„Potvrzovací dialog stojí nad tou obrazovkou, ze které akt vyšel"* — three screens draw the
 * card, which is why this is here and not beside one of them — and `10a` (90 Adresy a routování)
 * gives the act's own address the same question as a page where no script runs. One set of
 * words serves both; a second would drift.
 *
 * `refusal` is there when the act was refused and the question is being asked again: `9g` keeps
 * a refusal inside the card, and a card that came back empty would have taken the person's work
 * with it. Absent on the way in, where every field is at its default and nothing is wrong.
 */
export function questionFor(
  action: string | null,
  invoice: Invoice,
  today: Temporal.PlainDate,
  refusal?: Refusal,
): Question | null {
  let id = invoice.id
  let named = invoice.number === null ? 'koncept' : `fakturu ${invoice.number}`

  let { saying, typed } = readRefusal(refusal)

  if (action === 'cancel') {
    if (isSettled(invoice)) return settledCancelQuestion(invoice)

    let cancelled = invoice.series === 'correction' ? `opravný doklad ${invoice.number}` : named

    return {
      children: (
        <>
          Doklad zůstane v přehledu se stavem Storno a nedá se vrátit. Jeho číslo zůstává zabrané
          navždy a odběrateli se automaticky neposílá nic.
        </>
      ),
      confirmLabel: 'Stornovat',
      danger: true,
      post: routes.invoices.cancel.href({ id }),
      title: `Stornovat ${cancelled}?`,
    }
  }

  if (action === 'discard') {
    return {
      children: (
        <>
          Koncept nemá číslo a nikde se nepočítá, takže po něm nic nezůstane. Vystavená faktura se
          takhle smazat nedá — ta se stornuje.
        </>
      ),
      confirmLabel: 'Smazat',
      danger: true,
      post: routes.invoices.discard.href({ id }),
      title: 'Smazat koncept?',
    }
  }

  if (action === 'mark-paid') return paymentCard(invoice, today, refusal, null)

  /*
   * The smallest card in the app, and `7m` says why that is a consequence rather than a lack:
   * *„celý obsah rozhodnutí už stojí na dokladu."* The amount is the document's own total and the
   * way the money travels is printed on it.
   */
  if (action === 'refund') {
    let refundedOnSays = saying('refundedOn')
    let amount = formatAmountWithCurrency(correctionSize(invoice))
    /* Unreachable on a corrective document, which is the only kind this act is offered on —
       named so the sentence stays a sentence if it ever is reached. */
    let corrected = invoice.corrects === null ? 'faktury' : `faktury ${invoice.corrects.number}`

    return {
      children: (
        <>
          Doklad {invoice.number} dostane datum vrácení a z {corrected} zmizí doplněk vrátit{' '}
          {amount}. Částka ani stav faktury se nemění — vrací se celý doklad.
        </>
      ),
      confirmLabel: 'Označit vrácení',
      fields: (
        <>
          <div mix={factRowStyle}>
            <div mix={fieldColumnStyle}>
              {/* *peněz* is the whole of what separates it from *Datum vrácení* on the card
                  that returns a document for correction — opposite directions of one word,
                  and the new card is the one that carries the distinguishing word (`7m`). */}
              <label mix={fieldLabelStyle} for="dialog-refunded-on">
                Datum vrácení peněz
              </label>
              <input
                aria-describedby={describes('refundedOn', refundedOnSays)}
                aria-invalid={refundedOnSays === undefined ? undefined : 'true'}
                autofocus={refundedOnSays !== undefined}
                class="num"
                id="dialog-refunded-on"
                /* Money that has already left, as a payment is money that has already come —
                   so the same ceiling `7g` puts on the payment's date. The write-off has none
                   because it records a decision rather than a movement. */
                max={today.toString()}
                mix={inputStyle}
                name="refundedOn"
                required
                type="date"
                value={typed('refundedOn', today.toString())}
              />
            </div>
            <p id={factId('refundedOn')} mix={factColumnStyle}>
              Ukáže se na dokladu pod stavem.
            </p>
            {refundedOnSays === undefined ? null : (
              <span id={problemId('refundedOn')} mix={[fieldErrorStyle, refusalAcrossRowStyle]}>
                {refundedOnSays}
              </span>
            )}
          </div>
        </>
      ),
      post: routes.invoices.refund.href({ id }),
      title: `Označit vrácení ${amount}?`,
    }
  }

  if (action === 'write-off') {
    let customReasonSays = saying('customReason')
    let reasonSays = saying('reason')
    let writtenOffOnSays = saying('writtenOffOn')

    return {
      children: (
        <>
          Odpis není storno: doklad, jeho číslo i částka zůstávají a nic se odběrateli neposílá.
          Mění se jen to, že se peníze přestanou vymáhat —{' '}
          {formatAmountWithCurrency(amountOutstanding(invoice))} odejde z nezaplacených pod vlastní
          řádku. Vzít zpět to jde.
        </>
      ),
      confirmLabel: 'Odepsat',
      fields: (
        <>
          {/*
            The choice and the box are one value: the option's text, or for *Jiný důvod* what is
            typed in its place (`resolvedReason`). The box stands whether it is needed or not —
            `7e`: a box revealed on choosing would change the card's height under the hand on
            its way to *Odepsat*, and an empty one explains the last option before it is picked.

            The empty first option is not a choice (`value=""`, not `disabled`, so it can be
            chosen again): a reason preselected would turn every click-through into a claim about
            the customer, and leaves the store's refusal nothing to refuse.
          */}
          <div mix={dialogFieldStyle}>
            <label mix={fieldLabelStyle} for="dialog-write-off-reason">
              Důvod odpisu
            </label>
            <select
              aria-describedby={reasonSays === undefined ? undefined : problemId('reason')}
              aria-invalid={reasonSays === undefined ? undefined : 'true'}
              autofocus={reasonSays !== undefined}
              id="dialog-write-off-reason"
              mix={selectStyle}
              name="reason"
              required
            >
              <option selected={typed('reason', '') === ''} value="">
                Vyberte důvod…
              </option>
              {WRITE_OFF_REASONS.map((option) => (
                <option key={option} selected={typed('reason', '') === option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            {reasonSays === undefined ? null : (
              <span id={problemId('reason')} mix={fieldErrorStyle}>
                {reasonSays}
              </span>
            )}
          </div>

          <div mix={dialogFieldStyle}>
            <label mix={fieldLabelStyle} for="dialog-write-off-custom-reason">
              Vlastní důvod
            </label>
            <input
              aria-describedby={
                customReasonSays === undefined ? hintId('customReason') : problemId('customReason')
              }
              aria-invalid={customReasonSays === undefined ? undefined : 'true'}
              autofocus={customReasonSays !== undefined}
              id="dialog-write-off-custom-reason"
              mix={inputStyle}
              name="customReason"
              type="text"
              value={typed('customReason', '')}
            />
            {customReasonSays === undefined ? (
              <span id={hintId('customReason')} mix={fieldHintStyle}>
                Vyplňuje se jen u volby Jiný důvod — pak je povinný a do historie jde místo ní.
              </span>
            ) : (
              <span id={problemId('customReason')} mix={fieldErrorStyle}>
                {customReasonSays}
              </span>
            )}
          </div>

          {/*
            One fact and no hint, which is what decides the rest of this row. The sentence
            names the only place the value shows on a screen — the year in the note under the
            status tag — and a refusal never replaces it, so it stands in a column of its own
            and the výměnný slot under the box, which `9g` gives to the hint and the refusal
            between them, stays empty until there is something to refuse.

            It says nothing about the accounting export, which also keeps the date. That
            output has no screen and no name anybody here would recognise, so describing it
            beside the field would be a second question rather than an answer.

            The label is the field's name and nothing after it: an accessible name is read at
            every pass over the field, and where the value lands is a description.
          */}
          <div mix={factRowStyle}>
            <div mix={fieldColumnStyle}>
              <label mix={fieldLabelStyle} for="dialog-write-off-date">
                Datum odpisu
              </label>
              <input
                class="num"
                aria-describedby={describes('writtenOffOn', writtenOffOnSays)}
                aria-invalid={writtenOffOnSays === undefined ? undefined : 'true'}
                autofocus={writtenOffOnSays !== undefined}
                id="dialog-write-off-date"
                mix={inputStyle}
                name="writtenOffOn"
                required
                type="date"
                value={typed('writtenOffOn', today.toString())}
              />
            </div>
            <p id={factId('writtenOffOn')} mix={factColumnStyle}>
              Určuje rok uvedený u odpisu.
            </p>
            {writtenOffOnSays === undefined ? null : (
              <span id={problemId('writtenOffOn')} mix={[fieldErrorStyle, refusalAcrossRowStyle]}>
                {writtenOffOnSays}
              </span>
            )}
          </div>
        </>
      ),
      post: routes.invoices.writeOff.href({ id }),
      title:
        invoice.series === 'correction'
          ? `Odepsat opravný doklad ${invoice.number}?`
          : `Odepsat ${named} jako nedobytnou?`,
    }
  }

  if (action === 'return') {
    let reasonSays = saying('reason')
    let returnedOnSays = saying('returnedOn')

    return {
      children: (
        <>
          Odeslaná faktura je jinak zamčená, protože odběratel drží kopii. Tímhle se odemkne k
          úpravě — číslo a datum vystavení zůstávají, změna jde do historie a doklad zůstane v „K
          opravě“, dokud nepůjde znovu ven.
        </>
      ),
      confirmLabel: 'Vrátit k opravě',
      fields: (
        <>
          <div mix={dialogFieldStyle}>
            <span mix={fieldLabelStyle}>
              <label for="dialog-return-reason">Co je na dokladu špatně</label>{' '}
              <span id={factId('reason')}>
                — skládá se z toho věta v e‑mailu i zápis do historie
              </span>
            </span>
            <input
              aria-describedby={describes('reason', reasonSays)}
              aria-invalid={reasonSays === undefined ? undefined : 'true'}
              autofocus={reasonSays !== undefined}
              id="dialog-return-reason"
              mix={inputStyle}
              name="reason"
              required
              type="text"
              value={typed('reason', '')}
            />
            {reasonSays === undefined ? null : (
              <span id={problemId('reason')} mix={fieldErrorStyle}>
                {reasonSays}
              </span>
            )}
          </div>

          <div mix={dialogFieldStyle}>
            <label mix={fieldLabelStyle} for="dialog-return-date">
              Datum vrácení
            </label>
            <input
              class="num"
              aria-describedby={returnedOnSays === undefined ? undefined : problemId('returnedOn')}
              aria-invalid={returnedOnSays === undefined ? undefined : 'true'}
              autofocus={returnedOnSays !== undefined}
              id="dialog-return-date"
              max={today.toString()}
              mix={inputStyle}
              name="returnedOn"
              required
              type="date"
              value={typed('returnedOn', today.toString())}
            />
            {returnedOnSays === undefined ? null : (
              <span id={problemId('returnedOn')} mix={fieldErrorStyle}>
                {returnedOnSays}
              </span>
            )}
          </div>
        </>
      ),
      post: routes.invoices.returnForCorrection.href({ id }),
      title: `Vrátit ${named} k opravě?`,
    }
  }

  return null
}
