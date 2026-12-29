import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import type { Customer } from '../../domain/customer.ts'
import { formatDate } from '../../domain/dates.ts'
import type {
  InvoiceFormAnchor,
  InvoiceFormErrors,
  InvoiceFormProblem,
  InvoiceFormValues,
} from '../../domain/invoice-form.ts'
import type { Invoice } from '../../domain/invoice.ts'
import type { RegistryNote } from '../../domain/public/registry.ts'
import {
  editMode,
  invoiceDeliveryLabel,
  paymentMethodLabel,
  readInvoiceDelivery,
} from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'
import { Choice } from '../../ui/choice.tsx'
import { CsrfField } from '../../ui/csrf-field.tsx'
import {
  Field,
  Fieldset,
  fieldHintStyle,
  fieldStyle,
  gridStyle,
  stackStyle,
} from '../../ui/field.tsx'
import {
  AUTOSAVE_INTENT,
  ISSUE_INTENT,
  ISSUE_LANDING_FIELD,
  ISSUE_VARIANTS_LABEL,
  issueAction,
  issueVariantRows,
  offersRemember,
  REMEMBER_ROW,
} from '../../ui/invoice-actions.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { bandLinkStyle } from '../../ui/public/band-style.ts'
import { primaryButton, secondaryButton } from '../../ui/public/button.ts'
import { inputStyle } from '../../ui/public/input-style.ts'
import { errors as errorCount } from '../../ui/public/plurals.ts'
import { SplitAction } from '../../ui/public/split-action-island.tsx'
import { WaitingLine } from '../../ui/waiting-line/component.tsx'
import { AutosaveIsland } from './public/autosave-island.tsx'
import { BillingPartyIsland } from './public/billing-party-island.tsx'
import { DueDateIsland } from './public/due-date-island.tsx'
import { InvoiceBandIsland } from './public/invoice-band-island.tsx'
import { InvoiceItemsIsland } from './public/invoice-items-island.tsx'
import { itemFieldId } from './public/item-field-id.ts'
import { PendingChangesIsland } from './public/pending-changes-island.tsx'

/**
 * Writing an invoice: who it is for on the left, what the document says on the
 * right, and the items across the bottom.
 *
 * The page actions live in the page head rather than under the form, which is where
 * the design puts them — title left, actions right, on one line. They reach the form
 * through the `form` attribute, so they stay ordinary submit buttons and the page
 * still works with scripting off.
 *
 * `5e` orders the koncept's head by degree of commitment: *Uloženo 14:22 · Náhled ·
 * Vystavit a… ▾*. The two buttons are the same POST with a different intent, and
 * `Náhled` opens a screen that shows a stored doklad, so there is no preview of figures
 * the store has never seen. It is one verb because it is one act: the saving beside it
 * belongs to the machine. Verb + verb holds where two acts really are named — `5d`, and
 * the editing of something already issued on `5b`.
 *
 * ## The form issues, from 20 Aug 2026
 *
 * It did not until then: saving produced a **draft** and issuing was a separate act on
 * the detail page. A koncept is a koncept whether or not it has been saved, so the act
 * stands here too, and one POST saves and issues.
 * What it is **not** is a side effect of saving: it is its own button, naming its own
 * act, and the save beside it still only saves.
 *
 * An issued invoice can still be edited here, because the customer has not seen it
 * yet, and so can a sent one returned for correction; the amber band says what the save
 * does and what is left after it, and the change goes into the history. There the head
 * has no issuing act — the number is spent — so the save keeps the primary. A sent
 * invoice nobody returned is `locked` in `editMode`, and this page is not reachable.
 */

const CUSTOMER_LIST_ID = 'customer-names'
const ORDER_LIST_ID = 'order-numbers'
const FORM_ID = 'invoice-form'

const columnsStyle = css({
  display: 'grid',
  gap: '30px 48px',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',

  '@media (max-width: 1000px)': {
    gridTemplateColumns: 'minmax(0, 1fr)',
  },
})

const billingBlockStyle = css({ marginTop: '-3px', minWidth: 0 })

const errorSummaryStyle = css({
  background: 'var(--color-danger-fill)',
  border: '1px solid var(--color-danger-line)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-danger-ink)',
  marginBottom: '22px',
  padding: '13px 15px',

  '& > strong': {
    display: 'block',
    fontFamily: 'var(--font-body)',
    fontSize: 'var(--font-size-xs)',
    fontWeight: 600,
    lineHeight: 'var(--line-height-xs)',
    marginBottom: '5px',
  },

  '& > ul': {
    fontSize: 'var(--font-size-xs)',
    lineHeight: 'var(--line-height-xs)',
    margin: 0,
    paddingLeft: '17px',
  },
})

const fieldNoteStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: '-4px 0 0',
})

const labelStyle = css({
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

/** `5a` sets the label's aside quieter than the label, on the same line. */
const labelAsideStyle = css({ color: 'var(--color-ink-soft)' })

/** `5a`'s order, common first — the same one `PAYMENT_METHODS` uses, minus the set-off. */
const PAYMENT_OPTIONS = (['bank', 'cash', 'card'] as const).map((payment) => ({
  label: paymentMethodLabel(payment),
  value: payment,
}))

const DELIVERY_OPTIONS = (['email', 'print'] as const).map((delivery) => ({
  label: invoiceDeliveryLabel(delivery),
  value: delivery,
}))

const lockedStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5px',
  minWidth: 0,
})

const lockedLabelStyle = css({
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const lockedHintStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

const pickerStyle = css({
  alignItems: 'flex-end',
  display: 'flex',
  gap: '8px',
})

/* The note belongs to the picker rather than to the column around it: `5a` sets it 5 px
   under the control, where the stack's own 12 px would read as a separate item. */
const pickerGroupStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5px',
})

/* The quiet voice of the note under the dates, with no margin of its own — this one is
   spaced by the gap it sits in. */
const pickerNoteStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: 0,
})

const pickerFieldStyle = css({
  display: 'flex',
  flex: 1,
  flexDirection: 'column',
  gap: '5px',
  minWidth: 0,
})

const selectStyle = css({
  background: 'var(--color-surface-raised)',
  border: '1px solid var(--color-line-control)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-text)',
  font: 'inherit',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  minHeight: '36px',
  padding: '6px 10px',
  width: '100%',
})

/** The key a row is drawn under, and the first half of every id in it. */
function rowKey(index: number): string {
  return `row-${index}`
}

/**
 * Where a bullet takes the reader.
 *
 * Field ids are the ones the controls derive for themselves — `Field` from its `name`, the
 * date island and the items island from their own row and column — so a bullet and its field
 * agree without either being handed an id.
 *
 * Two bullets lead off the screen instead: what the stored customer's card is missing is
 * fixed there, not here (`Odběratel - údaje 1m`), and what no field owns — the `Nastavení` sentences,
 * an invoice with no items — leads nowhere and stays plain text.
 */
function anchorHref(anchor: InvoiceFormAnchor, values: InvoiceFormValues): string | undefined {
  switch (anchor.kind) {
    case 'customer':
      return `#field-customer-${anchor.field}`
    case 'customerRecord':
      return values.customerId === ''
        ? undefined
        : routes.customers.detail.href({ id: values.customerId })
    case 'deliveryEmail':
    case 'dueDate':
    case 'issueDate':
      return `#field-${anchor.kind}`
    case 'invoice':
      return undefined
    case 'item':
      return `#${itemFieldId(rowKey(anchor.index), anchor.column)}`
  }
}

/** The sentence, and where it takes the reader when it has somewhere to take them. */
function bullet(problem: InvoiceFormProblem, values: InvoiceFormValues): RemixNode {
  let href = anchorHref(problem.anchor, values)

  return href === undefined ? (
    problem.message
  ) : (
    <a href={href} mix={bandLinkStyle}>
      {problem.message}
    </a>
  )
}

export type InvoiceFormPageProps = {
  customers: Customer[]
  /** Orders this customer has already been billed under — their rules and recent invoices. */
  orderNumbers: string[]
  editor?: LayoutEditor
  errors: InvoiceFormErrors
  /** Set when editing; absent for a new invoice. */
  invoice?: Invoice
  /**
   * What the stored record still lacks, for the band above the form. The doklad's list,
   * word for word — *„pás patří záznamu a jde s ním na každou obrazovku, kde ten záznam
   * je"* — and empty for anything that is not an open koncept.
   */
  missing: readonly InvoiceFormProblem[]
  orgName: string
  /** What the register said, when this page answers a *Načíst z ARES* round trip (`9c/5`). */
  registry?: RegistryNote
  /**
   * Which of the two blocks above the form this screen is entitled to, and for a refusal,
   * **which act was refused**.
   *
   * A `refused-` phase means an act was just turned down, and only that draws the summary, the
   * `role="alert"` and the caret. `opened` draws the band, which belongs to the record and
   * interrupts nobody. Never both — *„nad formulářem stojí nejvýš jeden červený blok"*
   * (`Banner a souhrn chyb`, 19. 8. 2026).
   *
   * The two refusals are told apart because *„Souhrn jmenuje akt, který selhal"*, and from
   * 20 Aug 2026 there are two acts to fail: a koncept that could not be written at all, and an
   * issuing refused by the fuller rule set `9c` locks it behind. A single heading would say
   * *nelze uložit* over a list of things that did not stop the saving.
   */
  phase: 'opened' | 'refused-issue' | 'refused-save'
  /**
   * What stopped that act, for the block above the form — never the whole of `errors`.
   * A koncept saves with errors in it, so counting the ones that let it through would
   * make the heading lie about the act.
   */
  blockers: readonly InvoiceFormProblem[]
  /** The MJ column's offer, from Nastavení → Číselníky. */
  units: string[]
  values: InvoiceFormValues
}

export function InvoiceFormPage(handle: Handle<InvoiceFormPageProps>) {
  return () => {
    let {
      customers,
      editor,
      errors,
      invoice,
      missing,
      orderNumbers,
      orgName,
      phase,
      blockers,
      registry,
      units,
      values,
    } = handle.props

    /*
     * The three facts everything below branches on, pulled out once. They are also
     * what the narrowing hangs off: `invoice` is destructured with `let`, so
     * TypeScript will not carry a narrowing through an alias.
     */
    let id = invoice?.id
    let number = invoice?.number ?? null
    let issued = invoice !== undefined && editMode(invoice) === 'recorded'
    /** Whether the save writes a koncept — the one save `9c` lets be incomplete. */
    let savesAKoncept = invoice === undefined || invoice.status === 'draft'

    /* Read off the picked card rather than the invoice's copy: what `5d`'s row asks is whether
       the two still differ, and on an unsaved form the invoice's copy is this select. */
    let picked = customers.find((customer) => customer.id === values.customerId)
    let delivery = readInvoiceDelivery(values.delivery)
    let remembers = offersRemember(delivery, picked?.delivery ?? null)

    let action =
      id === undefined ? routes.invoices.create.href() : routes.invoices.update.href({ id })

    /* Throwing away a pending edit is this same address asked for again: the server redraws the
       form from the stored record, and nothing is written. Derived beside `action` so the
       narrowing holds — an `id` defaulted to an empty string would build a URL that resolves to
       a different screen and say nothing about it. */
    let discardHref = id === undefined ? undefined : routes.invoices.edit.href({ id })

    /*
     * The caret goes to the first field the summary names, and only after a refused act
     * (`9c/1`: *„při pokusu o vystavení se vyskočí souhrn a fokus na první chybu"*). An
     * opened koncept takes nobody anywhere — *Upravit* is pressed by people going to change
     * the amount too, and stealing the caret on load is an accessibility fault besides.
     *
     * The attribute rather than a `ref`, so it holds before any island has hydrated.
     */
    let autofocusId =
      phase !== 'opened'
        ? blockers
            .map((problem) => anchorHref(problem.anchor, values))
            .find((href) => href?.startsWith('#') === true)
            ?.slice(1)
        : undefined

    let heading =
      id === undefined ? 'Nová faktura' : number === null ? 'Koncept faktury' : `Faktura ${number}`

    /*
     * `5b` and `5c`, both drawn in `07 Vystavení a historie` → **Pruh stavu dokladu**: the first sentence is
     * what the save does, and the second carries the whole difference between the two states —
     * sending is a possibility for `K odeslání` and a step still owed for `K opravě`. It names
     * where that step is and offers no button for it, because nothing on an unsaved form can be
     * sent. The number stays out: the heading right above already says it.
     *
     * **The first sentence is conditional, and the condition is the whole of its truth.** A
     * version is filed only by a change to something the sheet prints — `hasEditSinceFiled`
     * compares exactly those fields — and this form carries two that it does not: *E‑mail pro
     * odeslání* and *Doručení*. Save one of those alone and no version is filed and no history
     * written, which the unconditional sentence claimed otherwise. The condition stands in front
     * rather than trailing, so this and the dialog two elements below read as one rule and not as
     * two (`5f`, decided 19 Sep 2026).
     */
    let editBand =
      invoice?.returnedForCorrection === null
        ? 'Pokud se změnily údaje na dokladu, uložením vznikne jeho nová verze. Fakturu lze poté odeslat z detailu.'
        : 'Pokud se změnily údaje na dokladu, uložením vznikne jeho nová verze. Fakturu je poté potřeba znovu odeslat z detailu.'

    return (
      <Layout
        actions={
          <>
            {/*
              A koncept saves itself, so the head says *when* rather than offering to do it:
              `AutosaveIsland` draws `Uloženo 14:22` where it stands, and the submit it replaces
              is the one the no-script path still needs (`5e`). It is the block's first child
              because that is where the readout belongs and nowhere else — see `actionsStyle`.

              Editing something already issued is the other model entirely: changes wait there,
              each save files a document version, and the head keeps the act as a press.
              `formnovalidate` goes with the koncept for the same reason — `Název / jméno` is
              `required` because an invoice needs it, and a browser that refuses to submit turns
              that into a rule about the **koncept**, which `9c` says it is not.
            */}
            {savesAKoncept ? (
              <AutosaveIsland formId={FORM_ID} intent={AUTOSAVE_INTENT} />
            ) : (
              <>
                {/*
                  `5b`'s own act, and the reason the leaving question can use the same words: one
                  act, one name. A link rather than a button because it writes nothing — the
                  address draws the form again from the stored record, which is the whole of
                  discarding.

                  **`data-rmx-document`, and that is what makes it work at all.** An intercepted
                  navigation diffs the document, and a diff sets an input's `value` *attribute* —
                  which a field somebody has typed into ignores, because its value is a property
                  by then. So the redraw would leave every edited field exactly as it was and the
                  act would quietly do nothing. Handing the navigation to the browser rebuilds the
                  page, which is also what the no-script path does, so one behaviour serves both.

                  `data-discard` is how the leaving question knows a press of this is an answer
                  rather than something to ask about.
                */}
                <a data-discard data-rmx-document href={discardHref} mix={secondaryButton}>
                  Zahodit změny
                </a>
                <button form={FORM_ID} mix={primaryButton} name="intent" type="submit" value="save">
                  Uložit změny
                </button>
              </>
            )}
            <button
              form={FORM_ID}
              mix={secondaryButton}
              name="intent"
              type="submit"
              value="save-and-preview"
            >
              {/*
                One act, one verb, and the same name the doklad's own button carries — the saving
                underneath belongs to the machine and a name that announced it would promise
                something that happened thirty seconds ago by itself (`5e`). Where changes still
                wait for a press, both verbs are still true and both are said.
              */}
              {savesAKoncept ? 'Náhled' : 'Uložit a zobrazit náhled'}
            </button>
            {/*
              The act itself, and only where there is a koncept to perform it on: an invoice
              already issued has spent its number, and `5b`'s screen is about re-filing its PDF.

              `5e` orders the head by degree of commitment — *Uloženo 14:22 · Náhled · Vystavit
              a… ▾* — which is also why nothing beside it takes the primary: `button.ts` allows
              one to a screen, and the act that spends a number outranks every other.
            */}
            {savesAKoncept ? (
              <SplitAction
                field={ISSUE_LANDING_FIELD}
                form={FORM_ID}
                intent={{ name: 'intent', value: ISSUE_INTENT }}
                menuLabel={ISSUE_VARIANTS_LABEL}
                remember={remembers ? REMEMBER_ROW : undefined}
                variants={issueVariantRows(issueAction(delivery).value ?? '')}
              />
            ) : null}
          </>
        }
        banner={issued ? editBand : undefined}
        breadcrumbs={[
          { href: routes.invoices.index.href(), label: 'Faktury vydané' },
          ...(id === undefined
            ? [{ label: 'Nová' }]
            : [
                { href: routes.invoices.detail.href({ id }), label: number ?? 'Koncept' },
                { label: 'Úprava' },
              ]),
        ]}
        editor={editor}
        heading={heading}
        orgName={orgName}
        section="invoices"
        title={heading}
      >
        {/*
          One block, and which one is the phase's answer. The summary names **the act that
          failed** — *"Souhrn jmenuje akt, který selhal"* — so a koncept refused by one
          unreadable date must not be counted as three errors because two more are waiting for
          `Vystavit`. The band names **the record**, so it stands wherever that record is drawn
          and says the same sentence the doklad says.
        */}
        {phase !== 'opened' ? (
          blockers.length === 0 ? null : (
            <div mix={errorSummaryStyle} role="alert">
              <strong>
                {`${phase === 'refused-issue' ? 'Fakturu nelze vystavit' : 'Fakturu nelze uložit'} — ${errorCount(blockers.length)}`}
              </strong>
              <ul>
                {blockers.map((problem) => (
                  <li key={problem.message}>{bullet(problem, values)}</li>
                ))}
              </ul>
            </div>
          )
        ) : (
          <InvoiceBandIsland
            problems={missing.map((problem) => ({
              href: anchorHref(problem.anchor, values),
              message: problem.message,
            }))}
          />
        )}

        <form action={action} id={FORM_ID} method="post">
          <CsrfField />
          {/*
            No control for it — the customer's preference decides how their invoices round
            and the document keeps a copy. Hidden rather than absent so the value survives
            the trip out to the preview and back.
          */}
          <input name="rounding" type="hidden" value={values.rounding} />
          <div mix={columnsStyle}>
            {/*
              The line belongs to the whole block, because a register answer rewrites the whole
              block (`9c/5`). It keeps three pixels while idle, so the margin gives them back and
              the legend stays level with the one across the page.
            */}
            <div mix={billingBlockStyle}>
              <WaitingLine frame="billing-party" />
              <Fieldset legend="Odběratel">
                <div mix={stackStyle}>
                  {/*
                  Picking a stored customer is a round trip: "Načíst" posts the form
                  and the server fills the fields below from that record. A select
                  cannot copy anything into them on its own without JavaScript, and
                  a picker that silently did nothing would be worse than a button.

                  The fields stay editable afterwards, because they are the copy that
                  gets printed — correcting an address here must not rewrite last
                  year's invoices, so the document keeps its own.
                */}
                  <div mix={pickerGroupStyle}>
                    <div mix={pickerStyle}>
                      <div mix={pickerFieldStyle}>
                        <label mix={lockedLabelStyle} for="customerId">
                          Ze seznamu odběratelů
                        </label>
                        <select id="customerId" mix={selectStyle} name="customerId">
                          <option selected={values.customerId === ''} value="">
                            — bez uloženého odběratele —
                          </option>
                          {customers.map((customer) => (
                            <option
                              key={customer.id}
                              selected={customer.id === values.customerId}
                              value={customer.id}
                            >
                              {customer.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      {/*
                      `formnovalidate` unconditionally, for the reason the save button has it
                      conditionally: this round trip writes nothing, so there is no rule set
                      for the browser to hold it to. Without it the native check refuses the
                      submit on behalf of an empty `Název / jméno` — the very field the pick is
                      about to fill — and the picker is dead exactly where it is used most, on
                      an invoice that has nothing in it yet.
                    */}
                      <button
                        formnovalidate
                        mix={secondaryButton}
                        name="intent"
                        type="submit"
                        value="pick-customer"
                      >
                        Načíst
                      </button>
                    </div>
                    {/*
                    Naming what travels, because two of the six are not checked again: rounding
                    has no control on this form at all, so unsaid it is a rule somebody meets
                    for the first time in the figure under the table, and the send address is
                    read by nobody between here and the document leaving.

                    It names the act rather than the button, because the values arrive the
                    same way for somebody who opens the form from a customer and never
                    touches the picker. The order follows the form, the exception comes last,
                    and the last sentence is the only place the form owns up to rounding when
                    the block under the items says nothing.
                  */}
                    <p mix={pickerNoteStyle}>
                      Načtením odběratele se převezme adresa, e‑mail pro odeslání, splatnost, způsob
                      úhrady, doručení a zaokrouhlení. Na faktuře můžete upravit všechno kromě
                      zaokrouhlení — to se nastavuje na kartě odběratele. Bez uloženého odběratele
                      se nezaokrouhluje.
                    </p>
                  </div>

                  <BillingPartyIsland
                    autofocusId={autofocusId}
                    errors={errors.customer}
                    listId={CUSTOMER_LIST_ID}
                    lookupHref={routes.registry.lookup.href()}
                    note={registry}
                    values={values.customer}
                  />
                  <Field
                    error={errors.deliveryEmail}
                    hint="Přebírá se od odběratele. Na faktuře se netiskne."
                    label="E‑mail pro odeslání"
                    name="deliveryEmail"
                    type="email"
                    value={values.deliveryEmail}
                  />
                </div>

                {/*
                A native <datalist> rather than the Combobox component: the combobox
                clears text that matches no option on blur, which would silently throw
                away the name of a customer being invoiced for the first time.
              */}
                <datalist id={CUSTOMER_LIST_ID}>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.name} />
                  ))}
                </datalist>
              </Fieldset>
            </div>

            <Fieldset legend="Doklad">
              <div mix={stackStyle}>
                {/*
                  The design's locked field: still readable, with the reason directly
                  underneath rather than greyed out and unexplained. A draft has no
                  number to show — numbers are spent at issue, never before.
                */}
                {number === null ? null : (
                  <div mix={lockedStyle}>
                    <span mix={lockedLabelStyle}>Číslo faktury</span>
                    <input
                      class="num"
                      disabled
                      id="invoice-number"
                      mix={inputStyle}
                      type="text"
                      value={number}
                    />
                    <span mix={lockedHintStyle}>
                      Nelze měnit po vystavení — je to i variabilní symbol platby.
                    </span>
                  </div>
                )}

                {issued && invoice !== undefined ? (
                  <div mix={lockedStyle}>
                    <span mix={lockedLabelStyle}>Datum vystavení</span>
                    <input
                      class="num"
                      disabled
                      id="issued-on"
                      mix={inputStyle}
                      type="text"
                      value={formatDate(invoice.issueDate)}
                    />
                    <span mix={lockedHintStyle}>Na datu vystavení stojí číselná řada.</span>
                    {/*
                      No hidden twin for the value: this input is disabled and submits
                      nothing, and the date island below still carries the real
                      `issueDate` field — hidden rather than removed, exactly so it
                      keeps submitting. Two fields of the same name would race.
                    */}
                  </div>
                ) : null}

                <div mix={gridStyle}>
                  <DueDateIsland
                    autofocusId={autofocusId}
                    dates={{
                      dueDate: values.dueDate,
                      dueDays: values.dueDays,
                      issueDate: values.issueDate,
                    }}
                    dueDateError={errors.dueDate}
                    hideIssueDate={issued}
                    issueDateError={errors.issueDate}
                  />
                </div>

                <p mix={fieldNoteStyle}>
                  Když datum splatnosti necháte prázdné, doplní se podle počtu dní z Nastavení.
                </p>

                <div mix={fieldStyle}>
                  <span mix={labelStyle}>Způsob úhrady</span>
                  <Choice
                    label="Způsob úhrady"
                    name="payment"
                    options={PAYMENT_OPTIONS}
                    value={values.payment}
                  />
                </div>

                <div mix={fieldStyle}>
                  <span mix={labelStyle}>
                    Doručení <span mix={labelAsideStyle}>— podle odběratele, lze změnit</span>
                  </span>
                  <Choice
                    label="Doručení"
                    name="delivery"
                    options={DELIVERY_OPTIONS}
                    value={values.delivery}
                  />
                  <span mix={fieldHintStyle}>Určuje, co udělá hlavní tlačítko.</span>
                </div>

                {/*
                  Deliberately empty rather than prefilled from the customer: a one-off is
                  nearly always a different piece of work, so a different order, and a
                  wrong number is worse than a blank one — it gets the invoice matched
                  against somebody else's budget.

                  A native `<datalist>` rather than a combobox component, and the same
                  reason as the customer picker above: a combobox clears text matching no
                  option on blur, which would throw away an order being used for the first
                  time. That is exactly the one worth typing.
                */}
                <Field
                  hint={
                    orderNumbers.length === 0
                      ? 'Tiskne se na fakturu. Nepovinné.'
                      : 'Tiskne se na fakturu. V nabídce jsou čísla, pod kterými se tomuhle odběrateli už fakturovalo.'
                  }
                  label="Číslo objednávky"
                  list={ORDER_LIST_ID}
                  name="orderNumber"
                  numeric
                  value={values.orderNumber}
                />
                <datalist id={ORDER_LIST_ID}>
                  {orderNumbers.map((number) => (
                    <option key={number} value={number} />
                  ))}
                </datalist>

                <Field label="Poznámka na faktuře" name="note" value={values.note} />
              </div>
            </Fieldset>
          </div>

          <Fieldset legend="Položky">
            {/*
              No sentence about VAT above the table. `5a` carries that line as a design note
              rather than a string, and the form is where this invoice is decided, not where
              the association's tax position is explained — that belongs to *Poznámka k DPH*
              in Nastavení, which the document copies and prints. There is no rate column to
              explain the absence of, either: the app never computes one.
            */}
            {/*
              Rendered by the server too, then hydrated in place — so there is no
              second copy of this markup to keep in step. Before hydration the
              add/remove buttons are ordinary submits; after it they change the
              rows locally and the totals follow every keystroke.
            */}
            <InvoiceItemsIsland
              autofocusId={autofocusId}
              rounding={values.rounding}
              rows={values.items.map((item, index) => ({
                ...item,
                /* Only what a refused save said. The live, quiet error the island works out
                   from the value itself — this is the other phase, and it arrives from here. */
                errors: {
                  description: errors.items[index]?.description,
                  quantity: errors.items[index]?.quantity,
                  unitPrice: errors.items[index]?.unitPrice,
                },
                key: rowKey(index),
              }))}
              units={units}
            />
          </Fieldset>
        </form>

        {/*
          Only where changes wait for a press. A koncept writes itself, so leaving it loses
          nothing and a window would ask about a decision that has already been made —
          `9g`, and the whole reason `5f` exists on this screen and on no other.
        */}
        {issued && number !== null ? (
          <PendingChangesIsland formId={FORM_ID} number={number} />
        ) : null}
      </Layout>
    )
  }
}
