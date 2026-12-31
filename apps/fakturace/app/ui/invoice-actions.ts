import { currentVersion } from '../domain/document-version.ts'
import type { Invoice, InvoiceDelivery, Payment } from '../domain/invoice.ts'
import {
  awaitsRefund,
  confirmedPayments,
  correctionDirection,
  invoiceState,
  isOutstanding,
} from '../domain/invoice.ts'
import { routes } from '../routes.ts'

/**
 * What can be done to an invoice right now, as data.
 *
 * One list, derived from the state, used by the table row, the invoice detail and
 * the customer's invoice history — so the three can never drift into offering
 * different things for the same invoice.
 *
 * ## The rule the design settles (12c)
 *
 * **The menu is always the whole menu; only the primary action of the state is
 * lifted out of it into a button.** So there is one list here, ordered once, and
 * `primary` names the entry that gets promoted — never a second copy of it.
 *
 * The rest of the design's rules, encoded:
 *
 * - **what does not apply disappears** rather than greying out. There is nothing to
 *   "send again" on a cancelled invoice. A greyed control is a question ("why
 *   can't I?"); an absent one is an answer. The exception is "Stornovat…", which
 *   stays visible for as long as cancelling is possible at all, so nobody hunts;
 * - **an ellipsis on the label means a confirmation follows**. Such an action is a
 *   link to the question's own address, not a form that posts straight through — see
 *   {@link InvoiceAction.asksFirst};
 * - the menu falls into four groups divided by rules, not headings: communication,
 *   files, the document itself, and what cannot be taken back;
 * - **"Otevřít doklad" drops on the document's own page** — you are on it;
 * - the row shows a short label ("Odeslat"), the detail's button the full one
 *   ("Odeslat e-mailem"), which is what `short` is for.
 *
 * Note what is *not* here: "Náhled" as a row action. Clicking the row opens the
 * document, so spending the one visible slot on it would waste it.
 */

export type InvoiceAction = {
  /** Cannot be taken back: red, in the last group of its own. */
  danger?: boolean
  /** Renders as a link. Mutually exclusive with `post`. */
  href?: string
  /**
   * Whether the link hands over a file rather than leading to a screen.
   *
   * The client runtime intercepts every same-origin link and fetches it as a page, which a
   * document served `Content-Disposition: attachment` is not — so this is what puts
   * `data-rmx-document` on the anchor and leaves the navigation to the browser. Without it the
   * item is a dead control: the URL moves and nothing is saved.
   */
  isDownload?: boolean
  /**
   * Whether the act asks before it happens — the ellipsis on the label, made true.
   *
   * Such an item is a link to the question's own address, to which the surface drawing it adds the
   * page to come back to (`asked-from.ts`).
   */
  asksFirst?: boolean
  /**
   * Whether the act ends on a different screen rather than back on the doklad.
   *
   * Sibling of `isDownload` above, and for the same kind of reason: a fact about the act that
   * only the act knows, deciding a `data-rmx-*` attribute the markup could not work out. A surface
   * standing where its acts land again asks for `data-rmx-history="replace"` — see
   * `DropdownActionsProps.keepsEntry` — and these are the ones it must not ask it for, because
   * they really do navigate and their entry is a step somebody will want to come back from.
   *
   * *Duplikovat* carries it, since it answers the edit form of the **copy**.
   */
  isDeparture?: boolean
  label: string
  /** Renders as a submit button in a form posting here. */
  post?: string
  /** The row's tighter wording, where the column is 180px and the label must fit. */
  short?: string
}

/** An act that leads somewhere: to its question or to the screen it is done on. */
export type InvoiceLink = InvoiceAction & { href: string }

export type InvoiceActions = {
  /** Whether this document keeps an internal note, which only its own page writes. */
  internalNote: boolean
  /** Grouped for the menu; empty groups are dropped by the renderer. */
  menu: InvoiceAction[][]
  /** The one action the state is asking for, or null when it is asking for nothing. */
  primary: InvoiceLink | null
}

/**
 * Where the actions are being shown, which is the only thing that changes the list.
 *
 * `preview` is the bar over the sheet. It takes `primary` and nothing else — the menu
 * stays on the detail — but it reads it from here rather than from a mapping of its own,
 * which is what `7d` means by *"třetí plocha vedle detailu a seznamu čte týž sloupec"*.
 */
export type ActionSurface = 'detail' | 'list' | 'preview'

/**
 * The id of one document's internal-note panel.
 *
 * Per document rather than one name for the app: the invoice table draws a panel on every row
 * that has a menu, so a single id would be fifty elements answering to one name and a trigger
 * opening whichever the browser found first.
 */
export function internalNotePopoverId(invoiceId: string): string {
  return `internal-note-${invoiceId}`
}

/**
 * The name of the frame one document's note is drawn in, on the screen that draws one.
 *
 * Per document like the panel's id above, and for the same reason. The panel is on both
 * screens and the frame is only on the doklad, so the island looks this name up and takes the
 * page it is standing on when nothing answers to it.
 *
 * Spelled apart from the popover's id rather than shared with it: a frame name and an element
 * id are two namespaces, and one string serving both would make a rename of either look safe.
 */
export function internalNoteFrameName(invoiceId: string): string {
  return `internal-note-frame-${invoiceId}`
}

/**
 * The CSS anchor a popover is drawn under, named after the popover itself.
 *
 * `position-anchor: auto` would be enough if a popover's invoker were always the thing it
 * should hang from. In the table it is not: the invoker is an item of the row menu, and
 * `Navigace a hlášky → Popover` says the anchor there is **the row's own "⋯"** — *„Kotva v řádku
 * tabulky je «⋯» toho řádku"* — because the menu is meant to close as the panel opens, and an
 * invoker inside a closed `<details>` is not rendered at all. Anchoring by name lets the
 * trigger and the panel agree without either being the other's invoker.
 *
 * Both surfaces name it the same way, so the panel needs no prop to tell them apart: on the
 * doklad the head's row wears this name, in the table the "⋯" does.
 */
export function popoverAnchorName(popoverId: string): string {
  return `--anchor-${popoverId}`
}

/**
 * The intent the koncept form writes itself under.
 *
 * A value the form and the controller have to agree on, spelled once. No button carries it: it is put on the body by the
 * island that saves, and the two handlers answer it with JSON instead of a screen.
 */
export const AUTOSAVE_INTENT = 'autosave'

/**
 * Where one payment's card is, or null where the invoice offers no way to correct its payments.
 *
 * The states `7d` gives *Upravit platbu…* — part paid, paid and overpaid. One rule for both of
 * its doors, the row in the totals and the item in the menu (`7h`), so they cannot come to
 * disagree about when a payment may be corrected. A written-off invoice gets neither: its way
 * back is *Vrátit odpis*, and its menu names nothing else about the money.
 */
export function paymentQuestionHref(
  invoice: Invoice,
  payment: Payment,
  today: Temporal.PlainDate,
): string | null {
  let state = invoiceState(invoice, today)
  if (state !== 'partial' && state !== 'paid' && state !== 'overpaid') return null

  return routes.invoices.askEditPayment.href({ id: invoice.id, paymentId: payment.id })
}

/**
 * Where *Vytisknout* leads: the sheet with the print dialog already up.
 *
 * Exported because the preview is that screen, and draws the act as its own print button rather
 * than as a link back to itself (`6d`).
 */
export function printHref(id: string): string {
  return `${routes.invoices.preview.href({ id })}?print=1`
}

/**
 * What can be done to an invoice right now.
 *
 * The acts that ask first link to the question's own path, which is the same wherever the row
 * is drawn: `10a` (90 Adresy a routování) gives the address to the question rather than to the
 * screen underneath. Which screen the act was chosen on the link adds where it is drawn
 * (`asked-from.ts`).
 */
export function invoiceActions(
  invoice: Invoice,
  today: Temporal.PlainDate,
  surface: ActionSurface = 'list',
): InvoiceActions {
  let id = invoice.id
  let state = invoiceState(invoice, today)

  let open: InvoiceAction = { href: routes.invoices.detail.href({ id }), label: 'Otevřít doklad' }
  let edit: InvoiceLink = { href: routes.invoices.edit.href({ id }), label: 'Upravit' }
  let pdf: InvoiceAction = {
    href: routes.invoices.document.href({ id }),
    isDownload: true,
    label: 'Stáhnout PDF',
  }
  let duplicate: InvoiceAction = {
    isDeparture: true,
    label: 'Duplikovat jako nový koncept',
    post: routes.invoices.duplicate.href({ id }),
    short: 'Duplikovat',
  }
  let cancel: InvoiceAction = {
    asksFirst: true,
    danger: true,
    href: routes.invoices.askCancel.href({ id }),
    label: 'Stornovat…',
  }

  let send: InvoiceLink = {
    href: routes.invoices.compose.href({ id }),
    label: 'Odeslat e‑mailem',
    short: 'Odeslat',
  }
  let sendAgain: InvoiceLink = { ...send, label: 'Odeslat znovu', short: 'Odeslat znovu' }
  /*
   * The act of a paper invoice in *K odeslání* — `7d`: *„Odeslat e‑mailem / Vytisknout — podle
   * doručení"*, and still *Vytisknout* once it was printed, because the app never sees paper come
   * out (`5d`). It opens the sheet with the dialog up, the way issuing with the print landing does;
   * *Předáno* is the band's act and never stands here.
   */
  let print: InvoiceLink = { href: printHref(id), label: 'Vytisknout' }
  let remind: InvoiceLink = {
    href: `${routes.invoices.compose.href({ id })}?kind=reminder`,
    label: 'Poslat upomínku',
  }
  // A dialog because the payment needs a date, not because it is dangerous: which
  // month the money lands in is a fact only the person entering it knows.
  let writeOff: InvoiceAction = {
    asksFirst: true,
    href: routes.invoices.askWriteOff.href({ id }),
    label: 'Odepsat jako nedobytnou…',
  }

  let returnForCorrection: InvoiceAction = {
    asksFirst: true,
    href: routes.invoices.askReturnForCorrection.href({ id }),
    label: 'Vrátit k opravě…',
  }

  /*
   * No ellipsis and no `asksFirst`, because no confirmation follows: since 12 Sep 2026 the item
   * opens the screen that issues the document (`7i`), the way *Odeslat e‑mailem* opens `8b`. It
   * was the sixth confirmation until the boundary in `10a` was written down — a card changes a
   * doklad, a screen issues one.
   */
  let correct: InvoiceAction = {
    href: routes.invoices.creditNote.href({ id }),
    label: 'Vystavit opravný doklad',
  }

  /*
   * `7m`'s card, and the primary the corrective document asks for until the money is back.
   * The ellipsis is the promise of it, the same as every other act that needs a date.
   */
  let markRefunded: InvoiceLink = {
    asksFirst: true,
    href: routes.invoices.askRefund.href({ id }),
    label: 'Zapsat vrácení…',
  }

  let markPaid: InvoiceLink = {
    asksFirst: true,
    href: routes.invoices.askMarkPaid.href({ id }),
    label: 'Zapsat platbu…',
  }

  /*
   * The menu's door to a payment, where it has one: `7h` gives it to the invoice with a single
   * payment, because the item is singular and names no payment. With two or more the rows in the
   * totals are the way in — they name each one by its date — and the item goes rather than
   * greying (`7d`). The detail only: no list row shows a payment (`3g · Seznam faktur`).
   */
  let [onlyPayment, ...morePayments] = confirmedPayments(invoice.payments)
  let editPaymentHref =
    surface !== 'detail' || onlyPayment === undefined || morePayments.length > 0
      ? null
      : paymentQuestionHref(invoice, onlyPayment, today)
  let editPayment: InvoiceAction | null =
    editPaymentHref === null
      ? null
      : { asksFirst: true, href: editPaymentHref, label: 'Upravit platbu…' }

  let removePayments: InvoiceAction = {
    label: removePaymentsLabel(invoice),
    post: routes.invoices.markUnpaid.href({ id }),
  }

  // Nothing to re-send or chase, and no number to cancel — a draft is deleted.
  let discard: InvoiceAction = {
    asksFirst: true,
    danger: true,
    href: routes.invoices.askDiscard.href({ id }),
    label: 'Smazat koncept…',
  }

  let [stateCommunication, stateDocument, statePrimary] = partsFor(state, {
    awaitsRefund: awaitsRefund(invoice),
    cancel,
    correct,
    discard,
    returnForCorrection,
    writeOff,
    delivery: invoice.delivery,
    duplicate,
    edit,
    editPayment,
    hasGone: invoice.sentOn !== null,
    id,
    isOwed: isOutstanding(invoice),
    markPaid,
    markRefunded,
    print,
    remind,
    removePayments,
    send,
    sendAgain,
  })

  /*
   * An increase takes the invoice's row of the table and loses what `7d` crosses out for it —
   * *„Zapsat vrácení, úprava, duplikace, další oprava, poznámka"*. Editing includes sending it
   * back for correction, which exists to unlock the edit; an issued corrective document is only
   * ever cancelled. Filtered here rather than given a row of its own, so an increase follows the
   * invoice's states wherever those change.
   */
  let isIncrease = correctionDirection(invoice) === 'increase'
  let crossedOut = [correct, duplicate, edit, markRefunded, returnForCorrection]
  /* `7d` gives the increase its reminder *„po splatnosti"* only (13 Sep 2026), where an invoice
     already offers one from the menu once it has gone out. */
  if (state !== 'overdue') crossedOut.push(remind)
  let keeps = (action: InvoiceAction) => !isIncrease || !crossedOut.includes(action)
  let communication = stateCommunication.filter(keeps)
  let document = stateDocument.filter(keeps)
  let primary = statePrimary !== null && keeps(statePrimary) ? statePrimary : null

  /*
   * `7d`: *"je v menu jen tam, kde uložená verze dokladu existuje — u konceptu ne."* The
   * item hands over a file, so where no file was filed it is not a dimmed control but no
   * control. A draft loses its last menu route to the document by this, and that is the
   * design's own answer: the way to what the document *says* is `Náhled` in the header,
   * which is drawn from data and stands in every state.
   */
  let filed = currentVersion(invoice.versions) !== null

  let groups = [
    [open, ...communication],
    filed ? [pdf] : [],
    document.filter((action) => action.danger !== true),
    document.filter((action) => action.danger === true),
  ]

  return {
    internalNote: keepsNote(state, invoice),
    menu: assemble(groups, primary, surface),
    primary,
  }
}

/** _Odebrat platbu_, or _všechny platby_ where there are more: the act takes them all at once. */
export function removePaymentsLabel({ payments }: Invoice): string {
  return payments.length > 1 ? 'Odebrat všechny platby' : 'Odebrat platbu'
}

/** A draft has no use for a note yet, and a corrective document leaves it to its invoice. */
function keepsNote(state: ReturnType<typeof invoiceState>, { corrects }: Invoice): boolean {
  return corrects === null && state !== 'draft' && state !== 'cancelled'
}

/** What tells two actions apart: where they lead or post. */
function addressOf(action: InvoiceAction): string | undefined {
  return action.post ?? action.href
}

type Parts = {
  /** Whether the corrective document is still asking for its refund — `7d`, `7m`. */
  awaitsRefund: boolean
  cancel: InvoiceAction
  correct: InvoiceAction
  discard: InvoiceAction
  returnForCorrection: InvoiceAction
  writeOff: InvoiceAction
  /** Which way this document leaves, which decides what an issued one asks for. */
  delivery: InvoiceDelivery
  duplicate: InvoiceAction
  edit: InvoiceLink
  /** *Upravit platbu…*, where the menu offers it — see `paymentQuestionHref`. */
  editPayment: InvoiceAction | null
  /**
   * Whether this document has already left, which only the corrective document has to ask.
   *
   * Every other state answers it by being the state — `issued` has not gone anywhere and
   * `sent` has. A corrective document keeps the one tag `7j` gives it whether it went out or
   * not, so the two labels `7j` names for its menu item have nothing else to tell them apart.
   */
  hasGone: boolean
  id: string
  /** Something is still to be paid, which a returned invoice does not say by its state. */
  isOwed: boolean
  markPaid: InvoiceLink
  markRefunded: InvoiceLink
  /** *Vytisknout*, the paper invoice's counterpart of `send`. */
  print: InvoiceLink
  remind: InvoiceLink
  removePayments: InvoiceAction
  send: InvoiceLink
  sendAgain: InvoiceLink
}

/** The state's own row of the design's mapping table: communication, document, primary. */
function partsFor(
  state: ReturnType<typeof invoiceState>,
  parts: Parts,
): [InvoiceAction[], InvoiceAction[], InvoiceLink | null] {
  let {
    awaitsRefund,
    cancel,
    correct,
    delivery,
    discard,
    duplicate,
    edit,
    editPayment,
    hasGone,
    id,
    isOwed,
    markPaid,
    markRefunded,
    print,
    remind,
    removePayments,
    returnForCorrection,
    send,
    sendAgain,
    writeOff,
  } = parts

  /*
   * Written off: the money is not coming, so nothing chases it and nothing counts it.
   *
   * No primary, because `7f` settles what the primary is for: *"primární tlačítko nese krok
   * dopředu"*, and a written-off receivable has none. There are two ways back: *Vrátit odpis*
   * when the write-off was a mistake, and *Zapsat platbu* when the money came after all, which
   * takes the write-off away with it.
   *
   * *Vrátit odpis* stands first in its group as the act of the state (`7h`), and keeps its own
   * name: `mark-unpaid` takes the payments back, and a write-off reversal takes none.
   */
  if (state === 'uncollectible') {
    return [
      [],
      [
        { label: 'Vrátit odpis', post: routes.invoices.restore.href({ id }) },
        markPaid,
        duplicate,
        cancel,
      ],
      null,
    ]
  }

  /*
   * Returned for correction: editing is unlocked and that is the whole point, so
   * "Upravit" stops being a menu item and becomes the thing the row asks for.
   */
  if (state === 'correcting') {
    return [[sendAgain], [...(isOwed ? [markPaid] : []), duplicate, cancel], edit]
  }

  /*
   * A corrective document is not an invoice, so it keeps three items and loses the rest of the
   * menu. `7j`, *Akce opravného dokladu*, is the source that decided this on the merits —
   * *„V Dalších akcích jsou tři položky a zbytek menu faktury mizí: Stáhnout PDF, Odeslat
   * e‑mailem (po odeslání Odeslat znovu) a Stornovat…"* — and `7d`'s row is its one-line form.
   *
   * The two that go, each for its own reason. An **internal note** belongs to the receivable,
   * and the receivable is carried by the invoice; writing it on two documents tied to each
   * other means looking for it on the other one. A **duplicate** *„kopie mínusového dokladu
   * není koncept faktury"* — it would come out as a fresh invoice with negative lines, bound
   * to nothing.
   *
   * **Storno stays**, against the literal reading of `7d`'s *Ubývá z menu* and with `7j`: it is
   * the only way out of a corrective document issued by mistake, and without it a wrong dobropis
   * stands for ever and the invoice's *vrátit* with it. A further correction is a different
   * matter and really is gone — `7j` issues one from the invoice, never from here.
   *
   * Sending is in the menu whatever happened at issuing, because a document deliverable only in
   * the second of its own creation is a dead end. The *Stáhnout PDF* group assembles itself
   * around this one, on the filed version issuing leaves behind.
   */
  if (state === 'correction') {
    return [[hasGone ? sendAgain : send], [cancel], awaitsRefund ? markRefunded : null]
  }

  if (state === 'draft') {
    let issue = { asksFirst: true, href: routes.invoices.askIssue.href({ id }), label: 'Vystavit…' }
    return [[], [edit, duplicate, discard], issue]
  }

  if (state === 'issued') {
    // It has not gone anywhere yet, so there is nothing to send *again* or chase.
    if (delivery === 'print') return [[send, print], [markPaid, edit, duplicate, cancel], print]
    return [[send], [markPaid, edit, duplicate, cancel], send]
  }

  /*
   * `3f` puts one action on an undelivered row: *Opravit*. It is the only thing the row
   * asks for — chasing payment or sending again to the address that just failed would
   * both be the wrong move.
   */
  if (state === 'undelivered') {
    let repair = { label: 'Opravit', href: routes.invoices.resend.href({ id }) }
    return [[repair], [markPaid, returnForCorrection, duplicate, cancel], repair]
  }

  if (state === 'sent') {
    return [[sendAgain, remind], [returnForCorrection, duplicate, cancel], markPaid]
  }

  if (state === 'overdue') {
    return [
      [sendAgain, remind],
      [markPaid, returnForCorrection, writeOff, duplicate, cancel],
      remind,
    ]
  }

  // Part paid: the rest is still owed, so this behaves like an unpaid invoice whose
  // primary is the next instalment rather than the first one.
  if (state === 'partial') {
    return [
      [sendAgain, remind],
      [...(editPayment === null ? [] : [editPayment]), writeOff, duplicate, cancel],
      markPaid,
    ]
  }

  // An overpayment is settled money with a decision attached: refund it, or leave
  // it against the next invoice. The corrective document is how the first is done.
  if (state === 'paid' || state === 'overpaid') {
    /*
     * Settled. No reminder to send. Correcting the one payment stands first in its group as the
     * act of the state, the way *Vrátit odpis* does on a written-off invoice (`7h`); taking every
     * payment back is *Odebrat všechny platby*. An overpayment sits here too — the money is in,
     * and the excess is a decision (refund it, or leave it against the next invoice), not a
     * chase. *Odeslat znovu* is here because a paid invoice is sent again as a matter of course:
     * the accountant wants a copy (`7h`).
     *
     * *Stornovat…* stays although it cannot go through yet (`7d`: visible for as long as a storno
     * is possible, and it is, once the payments are taken back). Its question says why and offers
     * that step — the refusal belongs in the card, not in a missing item (`9h`).
     */
    return [
      [sendAgain],
      [...(editPayment === null ? [] : [editPayment]), removePayments, correct, duplicate, cancel],
      null,
    ]
  }

  // Cancelled: everything is gone except the file and making a fresh start from it.
  return [[], [duplicate], null]
}

/**
 * Drops what the surface already shows, then removes groups left empty — the
 * renderer draws a rule between groups and an empty one would leave two together.
 *
 * The primary goes because it is the button beside the menu, and "Otevřít doklad"
 * goes on the detail because that is the page you are reading.
 */
function assemble(
  groups: InvoiceAction[][],
  primary: InvoiceLink | null,
  surface: ActionSurface,
): InvoiceAction[][] {
  let promoted = primary === null ? null : addressOf(primary)

  return groups
    .map((group) =>
      group.filter((action) => {
        if (addressOf(action) === promoted) return false
        return !(surface === 'detail' && action.label === 'Otevřít doklad')
      }),
    )
    .filter((group) => group.length > 0)
}
