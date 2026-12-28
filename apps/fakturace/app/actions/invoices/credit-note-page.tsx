import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { formatDate } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { CORRECTION_REASONS, settledOn } from '../../domain/invoice.ts'
import { formatAmount } from '../../domain/public/money.ts'
import { routes } from '../../routes.ts'
import { Choice } from '../../ui/choice.tsx'
import { CsrfField } from '../../ui/csrf-field.tsx'
import { fieldErrorStyle, fieldHintStyle, selectStyle } from '../../ui/field.tsx'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { primaryButton, secondaryButton } from '../../ui/public/button.ts'
import { inputStyle } from '../../ui/public/input-style.ts'

/**
 * Issuing a corrective document — `7i`, and a screen rather than a card.
 *
 * ## Why this is not the sixth confirmation
 *
 * `10a` and the *Dialog* card carry the test, decided 2 Sep 2026: *„změní-li se stav dokladu,
 * který už existuje — karta, i s poli; vznikne-li nový doklad s vlastním číslem, vlastní
 * adresou a vlastním PDF — obrazovka."* Every field below composes the content of a new
 * document rather than saying why somebody decided, which is what puts this act over the line —
 * *„To není otázka s přílohami, to je formulář dokladu."* `7j` draws what it produces: a doklad
 * with its own number out of the `ODD` run, its own address and its own PDF.
 *
 * ## What the surface owes the drawing
 *
 * Redrawn 12 Sep 2026 as `7i` (25 Opravný doklad). Four things come from it
 * and none of them is free choice:
 *
 * - the crumb ends in a **noun** and the verb stays on the button — `10a`, *Obrazovka aktu*;
 * - two columns, and the second carries **the sentence about the act, not a summary**: the
 *   number, the amount and the date already stand in the first, and *„dvě stejná čísla se
 *   nečtou jako součet, ale jako chyba"* (`5a`);
 * - that column has **no box and no frame** — Broadsheet does not structure a page with boxes,
 *   and `8b`'s panel is a box because it holds a list rather than a sentence;
 * - the acts stand in the page head, because *„dvojice tlačítek v patě je vlastnost karty, tedy
 *   toho jediného, co se tímhle odstraňuje"*. So there is no footer under the form at all.
 *
 * **The direction comes first** (`7i`, 13 Sep 2026): *„směr rozhoduje o dokladu, ne o částce"* —
 * it decides the sheet, the QR, the due date, the states and the acts, so the amount is typed
 * positive either way and the radio supplies the sign. *Datum splatnosti* belongs to an increase
 * only (`7o`) and is hidden under *Snížit* by `:has()` rather than by a script; a browser without
 * it shows the field, and the controller reads it only for an increase.
 *
 * **Two field groups are missing on purpose.** `7i` draws *Co se opravuje* and *Vypořádání
 * zaplacené částky*; design calls that *„nedodělek, ne otázka"* — it is work of its own, and
 * so is the checkbox that sends the document, which stays drawn and is not built until there
 * is a sending to do.
 *
 * **The reason is the write-off's shape** (`7i`, *„Týž tvar důvodu jako u odpisu"*): a choice
 * with an empty first option and a box that stands whether it is needed or not, stored as one
 * text. Here the stake is higher, because that text is printed as the document's item —
 * *Jiný důvod* would reach the customer as a line of an accounting document.
 */

/* The drawing's `minmax(0,1fr) 280px` with a 40px gutter, as `8b` runs it — the screen the
   redraw names as the one to take the shape from. It stacks where the aside would be narrower
   than its own sentence. */
const columnsStyle = css({
  alignItems: 'start',
  display: 'grid',
  gap: '24px 40px',
  gridTemplateColumns: 'minmax(0, 1fr) 280px',

  '@media (max-width: 900px)': {
    gridTemplateColumns: 'minmax(0, 1fr)',
  },
})

const stackStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

const fieldStyle = css({ display: 'flex', flexDirection: 'column', gap: '6px' })

/** The quiet label above a small field — the same one the cards use over theirs. */
const labelStyle = css({
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const amountInputStyle = css({ maxWidth: '180px' })

/*
 * On the form rather than on the field, because the state is the form's and `css()` nests only
 * under `&`. The field's own shape is written here too and the field takes no block of its own:
 * each `css()` block is a cascade layer, and a later one setting `display` would win whatever the
 * specificity. Keyed to the decrease rather than the increase, so the field stays visible wherever
 * `:has()` is not understood.
 */
const dueDateToggleStyle = css({
  '& [data-due-date]': { display: 'flex', flexDirection: 'column', gap: '6px' },

  '&:has(input[name="direction"][value="decrease"]:checked) [data-due-date]': {
    display: 'none',
  },
})

/* The switch keeps its own width, as the segmented control does on the invoice form, rather than
   stretching across the column it stands in. */
const directionFieldStyle = css({ alignItems: 'flex-start' })

const DIRECTION_OPTIONS = [
  { label: 'Snížit', value: 'decrease' },
  { label: 'Zvýšit', value: 'increase' },
]

/**
 * The second column: what the act is, in the drawing's own four sentences.
 *
 * `12.5px/1.7` in `7i` is a stand-in for the step — `Tokeny` is the spec and the neighbouring
 * step is `xs`. The ink is the drawing's `charcoal-600`, which is `--color-neutral-700` here
 * because that token is the one that holds in both schemes.
 */
const asideStyle = css({
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  margin: 0,
})

/** The run's name in full ink inside the quieter sentence, as `7i` sets it. */
const runStyle = css({ color: 'var(--color-text)' })

const actionsStyle = css({ alignItems: 'center', display: 'flex', gap: '10px' })

/**
 * The form the head's button reaches into.
 *
 * `5a` does the same and for the same reason: the acts belong in the head, and a `submit` there
 * is an ordinary one as long as it names the form it belongs to. Nothing about this needs a
 * script.
 */
const FORM_ID = 'credit-note-form'

/**
 * The controls this screen draws, which is what decides the shape a refusal takes.
 *
 * It lives here rather than beside the cards' list because this is where the controls are: a
 * refusal naming something the surface has not is, to the person in front of it, the state of
 * the document however the rule phrased it. That is `9g`'s test, and it is about the surface.
 */
const ADDRESSED_FIELDS: readonly string[] = [
  'amount',
  'direction',
  'dueDate',
  'issueDate',
  'customReason',
  'reason',
]

/** Whether a refusal naming this control is one this screen could have fixed. */
export function creditNoteAddresses(field: string | null): boolean {
  return field !== null && ADDRESSED_FIELDS.includes(field)
}

/**
 * What a refusal names, and what the person had typed when it arrived.
 *
 * Its own type rather than the cards', because the screen owns its own controls: the two shapes
 * are alike today and there is no rule keeping them so.
 */
export type CreditNoteRefusal = {
  /** The control the sentence stands under, or null when it is about the document itself. */
  field: string | null
  message: string
  /** What the person typed, so redrawing does not take their work with it. */
  submitted: FormData
}

export type CreditNotePageProps = {
  /**
   * The press this submission would be, so that making it twice is not two documents.
   *
   * Minted fresh for every drawing of the form and read back by the store. The screen
   * carries it the way the card does — a hidden field beside the CSRF token — because it is the
   * submission that has to be recognised, not the surface it left from.
   */
  actKey: string
  /** What *Datum splatnosti* opens with: the issue date plus the term in Nastavení (`7o`). */
  dueDate: Temporal.PlainDate
  editor?: LayoutEditor
  invoice: Invoice
  orgName: string
  refusal?: CreditNoteRefusal
  today: Temporal.PlainDate
}

export function CreditNotePage(handle: Handle<CreditNotePageProps>) {
  return () => {
    let { actKey, dueDate, editor, invoice, orgName, refusal, today } = handle.props

    /** What this field carries now: what was typed, or the value the screen opens with. */
    let typed = (name: string, fallback: string): string =>
      refusal === undefined ? fallback : String(refusal.submitted.get(name) ?? fallback)

    /** The sentence this control carries, when the refusal is the one naming it. */
    let saying = (name: string): string | undefined =>
      refusal !== undefined && refusal.field === name ? refusal.message : undefined

    /*
     * Both, when there is a refusal — the error first, because it is what has to be acted on.
     * The fact never leaves: `9g` keeps it out of the slot a refusal uses, so it is described
     * alongside rather than replaced.
     */
    let describes = (field: string, problem: string | undefined): string =>
      problem === undefined ? factId(field) : `${problemId(field)} ${factId(field)}`

    /*
     * A refusal about the document rather than about a control takes the primary away with it.
     * It is the rule about the unreachable primary action, decided 20 Aug 2026 and about any
     * surface: a button that can never succeed is not drawn. `Zrušit` stays, because a screen
     * somebody cannot leave is worse than one they cannot act on.
     */
    let refusedByState = refusal !== undefined && !creditNoteAddresses(refusal.field)

    let amountSays = saying('amount')
    let dueDateSays = saying('dueDate')
    let issueDateSays = saying('issueDate')
    let customReasonSays = saying('customReason')
    let reasonSays = saying('reason')

    let number = invoice.number ?? ''
    let heading = `Opravný doklad k faktuře ${number}`
    let settled = settledOn(invoice.total, invoice.payments)
    let detail = routes.invoices.detail.href({ id: invoice.id })

    return (
      <Layout
        actions={
          <div mix={actionsStyle}>
            <a href={detail} mix={secondaryButton}>
              Zrušit
            </a>
            {refusedByState ? null : (
              <button form={FORM_ID} mix={primaryButton} type="submit">
                Vystavit opravný doklad
              </button>
            )}
          </div>
        }
        banner={refusedByState ? refusal?.message : undefined}
        breadcrumbs={[
          { href: routes.invoices.index.href(), label: 'Faktury vydané' },
          { href: detail, label: invoice.number ?? 'Koncept' },
          { label: 'Opravný doklad' },
        ]}
        editor={editor}
        heading={heading}
        orgName={orgName}
        section="invoices"
        subtitle={[
          invoice.customer.name,
          settled === null ? null : `faktura zaplacená ${formatDate(settled)}`,
        ]
          .filter((part) => part !== null)
          .join(' · ')}
        title={heading}
      >
        <div mix={columnsStyle}>
          <form
            action={routes.invoices.createCreditNote.href({ id: invoice.id })}
            id={FORM_ID}
            method="post"
            mix={[stackStyle, dueDateToggleStyle]}
          >
            <CsrfField />
            <input name="actKey" type="hidden" value={actKey} />

            <div mix={[fieldStyle, directionFieldStyle]}>
              <span mix={labelStyle}>Směr opravy</span>
              <Choice
                label="Směr opravy"
                name="direction"
                options={DIRECTION_OPTIONS}
                value={typed('direction', 'decrease')}
              />
            </div>

            <div mix={fieldStyle}>
              <span mix={labelStyle}>
                <label for="credit-note-reason">Důvod opravy</label>{' '}
                <span id={factId('reason')}>— skládá se z něj popis položky na dokladu</span>
              </span>
              {/* `value=""` rather than `disabled`, so the empty option can be chosen again. */}
              <select
                aria-describedby={describes('reason', reasonSays)}
                aria-invalid={reasonSays === undefined ? undefined : 'true'}
                autofocus={reasonSays !== undefined}
                id="credit-note-reason"
                mix={selectStyle}
                name="reason"
                required
              >
                <option selected={typed('reason', '') === ''} value="">
                  Vyberte důvod…
                </option>
                {CORRECTION_REASONS.map((option) => (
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

            <div mix={fieldStyle}>
              <label mix={labelStyle} for="credit-note-custom-reason">
                Vlastní důvod
              </label>
              <input
                aria-describedby={
                  customReasonSays === undefined
                    ? hintId('customReason')
                    : problemId('customReason')
                }
                aria-invalid={customReasonSays === undefined ? undefined : 'true'}
                autofocus={customReasonSays !== undefined}
                id="credit-note-custom-reason"
                mix={inputStyle}
                name="customReason"
                type="text"
                value={typed('customReason', '')}
              />
              {customReasonSays === undefined ? (
                <span id={hintId('customReason')} mix={fieldHintStyle}>
                  Vyplňuje se jen u volby Jiný důvod — pak je povinný a na doklad jde místo ní.
                </span>
              ) : (
                <span id={problemId('customReason')} mix={fieldErrorStyle}>
                  {customReasonSays}
                </span>
              )}
            </div>

            <div mix={fieldStyle}>
              <label mix={labelStyle} for="credit-note-amount">
                Částka opravy
              </label>
              <input
                class="num"
                aria-describedby={amountSays === undefined ? undefined : problemId('amount')}
                aria-invalid={amountSays === undefined ? undefined : 'true'}
                autofocus={amountSays !== undefined}
                id="credit-note-amount"
                mix={[inputStyle, amountInputStyle]}
                name="amount"
                placeholder={formatAmount(invoice.total)}
                required
                type="text"
                value={typed('amount', '')}
              />
              {amountSays === undefined ? null : (
                <span id={problemId('amount')} mix={fieldErrorStyle}>
                  {amountSays}
                </span>
              )}
            </div>

            <div mix={fieldStyle}>
              <span mix={labelStyle}>
                <label for="credit-note-date">Datum vystavení</label>{' '}
                <span id={factId('issueDate')}>
                  — vlastní pole, aby šel doklad zapsat i zpětně k závěrce
                </span>
              </span>
              <input
                class="num"
                aria-describedby={describes('issueDate', issueDateSays)}
                aria-invalid={issueDateSays === undefined ? undefined : 'true'}
                autofocus={issueDateSays !== undefined}
                id="credit-note-date"
                mix={inputStyle}
                name="issueDate"
                required
                type="date"
                value={typed('issueDate', today.toString())}
              />
              {issueDateSays === undefined ? null : (
                <span id={problemId('issueDate')} mix={fieldErrorStyle}>
                  {issueDateSays}
                </span>
              )}
            </div>

            <div data-due-date>
              <label mix={labelStyle} for="credit-note-due-date">
                Datum splatnosti
              </label>
              <input
                class="num"
                aria-describedby={dueDateSays === undefined ? undefined : problemId('dueDate')}
                aria-invalid={dueDateSays === undefined ? undefined : 'true'}
                autofocus={dueDateSays !== undefined}
                id="credit-note-due-date"
                mix={inputStyle}
                name="dueDate"
                type="date"
                value={typed('dueDate', dueDate.toString())}
              />
              {dueDateSays === undefined ? null : (
                <span id={problemId('dueDate')} mix={fieldErrorStyle}>
                  {dueDateSays}
                </span>
              )}
            </div>
          </form>

          <p mix={asideStyle}>
            Opravný doklad je samostatný doklad s vlastním číslem z řady{' '}
            <span class="num" mix={runStyle}>
              ODD2026…
            </span>
            . Faktura <span class="num">{number}</span> zůstane platná a nezmění se — opravný doklad
            jí částku odečte. Po vystavení se neupravuje, jen stornuje. Doklad, který částku
            snižuje, nenese variabilní symbol ani QR platbu; ten, který ji zvyšuje, je výzva k
            platbě a nese obojí — variabilní symbol je číslo faktury{' '}
            <span class="num">{number}</span>.
          </p>
        </div>
      </Layout>
    )
  }
}

/** What pairs a control with the sentence under it. One form on the page, so the name is enough. */
function problemId(field: string): string {
  return `credit-note-problem-${field}`
}

/** What pairs a control with the hint in its výměnný slot, which a refusal takes over. */
function hintId(field: string): string {
  return `credit-note-hint-${field}`
}

/** What pairs a control with the standing fact about it — never replaced by a refusal. */
function factId(field: string): string {
  return `credit-note-fact-${field}`
}
