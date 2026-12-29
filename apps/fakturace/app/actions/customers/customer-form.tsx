import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { CustomerFormErrors, CustomerFormValues } from '../../domain/customer-form.ts'
import type { Customer, CustomerSummary } from '../../domain/customer.ts'
import { formatDate } from '../../domain/dates.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { routes } from '../../routes.ts'
import { CsrfField } from '../../ui/csrf-field.tsx'
import {
  Field,
  Fieldset,
  fieldHintStyle,
  SelectField,
  fieldStyle,
  stackStyle,
} from '../../ui/field.tsx'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { ghostButton, primaryButton, secondaryButton } from '../../ui/public/button.ts'
import { inputStyle } from '../../ui/public/input-style.ts'
import { invoices as invoiceCount } from '../../ui/public/plurals.ts'
import { firingPlans, soonestIssue } from '../../ui/recurrence-labels.ts'

/**
 * Editing a customer.
 *
 * ## It is the detail, in edit mode — not another screen
 *
 * Same two columns, same section headings, same field order as the read view, so
 * that saving reshuffles nothing: whatever you were looking at stays where it was,
 * only the boxes go away. That is the whole of design 12a, and the reason this file
 * mirrors `customer-detail.tsx` line for line rather than inventing its own layout.
 *
 * Two more rules from it:
 *
 * - **saving happens only in the bottom bar.** It is also the only place carrying
 *   "Archivovat", precisely so that nobody can reach archiving while reading. The way
 *   back out is not kept here to match: *Vrátit z archivu* sits in the head of every
 *   customer tab, because it pauses nothing and unlocks the screen — see
 *   `customer-layout.tsx`;
 * - **the invoice history is not shown here.** Nothing in it can be edited, and it
 *   would push the bar out of sight.
 *
 * Two things in the drawing are missing on purpose, each because it needs more than
 * markup: the **copy-address chips**, which want a field that grows as you type; and the
 * bar's **"unsaved changes in N fields"**, which wants something watching the inputs. The
 * copy address is one plain input until then, and the other is a to-do.
 *
 * There is no lookup in the register here, because `1m` draws none: filling a party from ARES
 * belongs to the invoice form (`9c/5`).
 */

const FORM_ID = 'customer-form'

const columnsStyle = css({
  display: 'grid',
  gap: '26px 48px',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',

  '@media (max-width: 1000px)': {
    gridTemplateColumns: 'minmax(0, 1fr)',
  },
})

const pairStyle = css({
  display: 'grid',
  gap: '14px',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
})

/** The postcode is a known width; the town takes what is left. */
const townPairStyle = css({
  display: 'grid',
  gap: '14px',
  gridTemplateColumns: '110px minmax(0, 1fr)',
})

const labelStyle = css({
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const optionalStyle = css({ color: 'var(--color-ink-soft)' })

const termRowStyle = css({ alignItems: 'center', display: 'flex', gap: '7px' })

const termInputStyle = css({ width: '74px' })

const termUnitStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

/* No size of its own: it is mixed onto `inputStyle`, which is `sm`, so the leading
   that goes with it is `sm`'s. */
const noteAreaStyle = css({
  fontFamily: 'var(--font-body)',
  lineHeight: 'var(--line-height-sm)',
  minHeight: '64px',
  resize: 'vertical',
})

/**
 * The blue note.
 *
 * Not a warning — nothing is wrong — but the single most surprising thing about
 * editing a customer, so it is stated rather than left to be discovered: an issued
 * invoice carries the details as they stood on the day it was issued, and no edit
 * here reaches back into one.
 */
/**
 * The save bar, stuck to the bottom of the window.
 *
 * `sticky` inside the page column, so it rides above the form while it is long
 * enough to scroll and simply sits under it when it is not. The negative margins
 * pull it out to the page's edges — it reads as a bar across the foot of the
 * window, not as a strip inset in the content.
 *
 * `--color-bg` rather than `--color-surface-raised` for exactly that reason: it is
 * the page's own surface running to the edges, opaque only so the form does not
 * scroll through it. In dark that keeps it flush with the page instead of a band
 * floating across the foot.
 */
const barStyle = css({
  alignItems: 'center',
  background: 'var(--color-bg)',
  borderTop: '1px solid var(--color-divider)',
  bottom: 0,
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  justifyContent: 'flex-end',
  margin: '32px -30px -48px',
  padding: '14px 30px',
  position: 'sticky',
})

/* On the form, not the button: the form is the flex item, so the auto margin has
   to sit there or the pair simply rides along at the right-hand end. */
const archiveFormStyle = css({ marginRight: 'auto' })

/**
 * Ghost, not secondary. Archiving is not one of the two things this bar is for, and
 * giving it a border would make it read as a third choice of equal weight.
 */
const archiveButtonStyle = css({
  color: 'var(--color-danger-ink)',
  paddingInline: 0,

  '&:hover:not(:disabled)': {
    background: 'transparent',
    color: 'var(--color-danger-ink)',
    textDecoration: 'underline',
  },
})

export type CustomerFormPageProps = {
  /** Set when editing; absent when creating. */
  customer?: Customer
  editor?: LayoutEditor
  errors: CustomerFormErrors
  orgName: string
  /** Their standing orders, for the band about what this edit will reach. Absent when new. */
  plans?: RecurrencePlan[]
  /** The figures behind the subtitle. Absent for a customer that does not exist yet. */
  summary?: CustomerSummary
  today: Temporal.PlainDate
  values: CustomerFormValues
}

const DELIVERY_OPTIONS = [
  { label: 'E‑mailem s PDF v příloze', value: 'email' },
  { label: 'Poštou', value: 'post' },
  { label: 'Osobně', value: 'in-person' },
]

const PAYMENT_OPTIONS = [
  { label: 'Bankovním převodem', value: 'bank' },
  { label: 'Hotově', value: 'cash' },
  { label: 'Kartou', value: 'card' },
]

/* Neutral, not amber. Amber in this app means something is wrong — a missing address, an
   invoice without the order it needs. This is a consequence of an edit done correctly, and
   spending the alarming colour on it would leave nothing louder for the states that are
   actually wrong. Same grey as the recurrence band on the overview. */
const impactStyle = css({
  background: 'var(--color-neutral-100)',
  borderRadius: 'var(--radius-md)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  marginBottom: '22px',
  maxWidth: '940px',
  padding: '12px 15px',
})

const ROUNDING_OPTIONS = [
  { label: 'Nezaokrouhlovat', value: 'none' },
  { label: 'Na celé koruny', value: 'crowns' },
  { label: 'Na desetihaléře', value: 'tenths' },
]

/**
 * What editing this record will reach, when it will reach it, and what it will not touch.
 *
 * The design calls this the form's most frequent silent surprise, and it is: a payment term
 * typed here lands on invoices nobody will look at before they go out.
 *
 * ## The rules are the subject, and they come first
 *
 * *"Pás jmenuje hranici, ne výčet"* — but the boundary has to be attached to something.
 * "Použijí se údaje odtud" states no subject: used by whom, for what? The reader is editing
 * a customer and has been handed a claim about machinery that is not on the screen. So the
 * sentence opens with the thing that does the taking — the standing orders — which both
 * names what the band is about and makes "odsud" mean this form.
 *
 * Two of the four are the ones worth naming: the address decides who the document is
 * addressed to, and the rounding moves the amount due.
 *
 * ## Paused by a person and paused by the archive are not the same state
 *
 * A rule somebody switched off may stay off forever, so an edit reaching it is not news and
 * the band stays away. An archived customer is one whose rules were all paused at once by
 * the archiving, and who is expected back — *"Vrátit z archivu"* is one press — so the band
 * still says what the edit will do, and says it without a date, because there is no
 * nearest issue to promise and the scheduler skips archived customers anyway.
 */
function RecurrenceImpact(
  handle: Handle<{ archived: boolean; plans: RecurrencePlan[]; today: Temporal.PlainDate }>,
) {
  return () => {
    let { archived, plans, today } = handle.props

    /* An ended rule is over for good and no edit reaches it, whatever the archive says. */
    let standing = plans.filter((plan) => plan.ended === null)
    let firing = firingPlans(plans, today)
    let soonest = soonestIssue(firing, today)

    if (archived ? standing.length === 0 : firing.length === 0) return null

    let one = firing.length === 1 && !archived

    return (
      <div mix={impactStyle}>
        <strong>
          {one
            ? 'Opakované pravidlo si odsud převezme adresu, splatnost, e‑mail i zaokrouhlení.'
            : 'Opakovaná pravidla si odsud převezmou adresu, splatnost, e‑mail i zaokrouhlení.'}
        </strong>{' '}
        {archived || soonest === null
          ? 'Teď jsou pozastavená, protože je odběratel v archivu — použijí je, až je znovu rozjedete. Ceny, položky a číslo objednávky si drží vlastní.'
          : `${one ? 'Použije' : 'Použijí'} je od nejbližšího vystavení ${formatDate(soonest)}. Ceny, položky a číslo objednávky si drží vlastní — ty se odsud neberou. Už vystavené faktury zůstávají, jak byly.`}
      </div>
    )
  }
}

export function CustomerFormPage(handle: Handle<CustomerFormPageProps>) {
  return () => {
    let { customer, editor, errors, orgName, plans, summary, today, values } = handle.props

    let id = customer?.id
    let heading = id === undefined ? 'Nový odběratel' : 'Upravit odběratele'

    let action =
      id === undefined ? routes.customers.create.href() : routes.customers.update.href({ id })

    let subtitle =
      summary === undefined
        ? 'Stačí název a e‑mail — zbytek se dá doplnit kdykoli později.'
        : [
            summary.customer.name,
            invoiceCount(summary.invoiceCount),
            summary.lastInvoiceOn === null
              ? 'zatím bez faktury'
              : `poslední ${formatDate(summary.lastInvoiceOn)}`,
          ].join(' · ')

    return (
      <Layout
        breadcrumbs={[
          { href: routes.customers.index.href(), label: 'Odběratelé' },
          ...(id === undefined
            ? [{ label: 'Nový' }]
            : [
                { href: routes.customers.detail.href({ id }), label: values.name },
                { label: 'Úprava' },
              ]),
        ]}
        editor={editor}
        heading={heading}
        orgName={orgName}
        section="customers"
        subtitle={subtitle}
        title={heading}
      >
        <form action={action} id={FORM_ID} method="post">
          <CsrfField />
          <div mix={columnsStyle}>
            <Fieldset legend="Fakturační údaje">
              <div mix={stackStyle}>
                <Field
                  error={errors.name}
                  label="Název / jméno"
                  name="name"
                  required
                  value={values.name}
                />
                <div mix={pairStyle}>
                  {/*
                    The hint asks a question the record can answer — does this party have an
                    IČO — because the one it used to ask, whether they are a fyzická osoba, is
                    a category nothing here holds and that a sole trader answers the wrong way
                    round (`Odběratel` 1t).
                  */}
                  <Field
                    error={errors.identificationNumber}
                    hint="Vyplňte, pokud má odběratel IČO."
                    label="IČO"
                    name="identificationNumber"
                    numeric
                    value={values.identificationNumber}
                  />
                  <Field
                    /* The condition is whether the party has a DIČ, not whether it pays VAT:
                       keying the instruction on plátcovství would carry the implication that a
                       non-payer has none, and an identifikovaná osoba is neither. */
                    hint="Vyplňte, pokud má odběratel DIČ."
                    label="DIČ"
                    name="taxNumber"
                    numeric
                    value={values.taxNumber}
                  />
                </div>
                <Field label="Ulice a číslo" name="street" value={values.street} />
                <div mix={townPairStyle}>
                  <Field label="PSČ" name="zip" numeric value={values.zip} />
                  <Field label="Město" name="city" value={values.city} />
                </div>
                {/*
                  One line for the whole address group, and the only thing on this form that
                  says anything about the address at all: the record's two gates are not the
                  same fields, and this is the one the form cannot otherwise show. Saving needs
                  a name and an e-mail (`readCustomerForm`); issuing needs the address
                  (`missingBillingDetails`), and the band that says so lives where the record
                  is read — its *Doplnit údaje* leads here (`Odběratel - údaje` 1m).

                  A sentence rather than a mark on the fields, because a mark is what `Field`
                  ties to the browser's `required`, and a half-filled record has to stay
                  savable.
                */}
                <span mix={fieldHintStyle}>
                  Adresa je potřeba k vystavení faktury, ne k uložení záznamu.
                </span>
                <label mix={fieldStyle} for="field-founder">
                  <span mix={labelStyle}>
                    Zřizovatel <span mix={optionalStyle}>(nepovinné, jen pro přehled)</span>
                  </span>
                  <input
                    id="field-founder"
                    mix={inputStyle}
                    name="founder"
                    type="text"
                    value={values.founder}
                  />
                </label>
              </div>
            </Fieldset>

            <Fieldset legend="Kontakt a výchozí hodnoty">
              <div mix={stackStyle}>
                <Field
                  error={errors.email}
                  label="E‑mail pro faktury"
                  name="email"
                  required
                  type="email"
                  value={values.email}
                />
                <Field
                  error={errors.ccEmail}
                  hint="Druhý příjemce e‑mailu — často ředitel nebo hospodářka."
                  label="Kopie na"
                  name="ccEmail"
                  type="email"
                  value={values.ccEmail}
                />
                <Field
                  hint="Komu zavolat, když je faktura na co se ptát."
                  label="Kontaktní osoba"
                  name="contactName"
                  value={values.contactName}
                />
                <div mix={pairStyle}>
                  <Field label="Telefon" name="phone" numeric value={values.phone} />
                  <label mix={fieldStyle} for="field-dueDays">
                    <span mix={labelStyle}>Splatnost</span>
                    <span mix={termRowStyle}>
                      <input
                        class="num"
                        id="field-dueDays"
                        min="0"
                        mix={[inputStyle, termInputStyle]}
                        name="dueDays"
                        step="1"
                        type="number"
                        value={values.dueDays}
                      />
                      <span mix={termUnitStyle}>dní</span>
                    </span>
                    {errors.dueDays === undefined ? (
                      <span mix={fieldHintStyle}>Prázdné = podle Nastavení.</span>
                    ) : (
                      <span mix={fieldHintStyle}>{errors.dueDays}</span>
                    )}
                  </label>
                </div>
                <div mix={pairStyle}>
                  <SelectField
                    label="Způsob doručení"
                    name="delivery"
                    options={DELIVERY_OPTIONS}
                    value={values.delivery}
                  />
                  <SelectField
                    label="Způsob platby"
                    name="payment"
                    options={PAYMENT_OPTIONS}
                    value={values.payment}
                  />
                </div>
                <SelectField
                  hint="Rozdíl se na faktuře vytiskne jako vlastní řádek. Platí pro nové faktury; už vystavené nesou to, s čím odešly."
                  label="Zaokrouhlení"
                  name="rounding"
                  options={ROUNDING_OPTIONS}
                  value={values.rounding}
                />
                <label mix={fieldStyle} for="field-note">
                  <span mix={labelStyle}>
                    Interní poznámka <span mix={optionalStyle}>(na fakturu se netiskne)</span>
                  </span>
                  <textarea
                    id="field-note"
                    mix={[inputStyle, noteAreaStyle]}
                    name="note"
                    rows={3}
                    value={values.note}
                  />
                </label>
              </div>
            </Fieldset>
          </div>

          {plans === undefined ? null : (
            <RecurrenceImpact archived={customer?.archived ?? false} plans={plans} today={today} />
          )}
        </form>

        {/*
          Outside the form on purpose. "Archivovat" posts somewhere else entirely, and
          a form inside a form is invalid HTML that browsers resolve by dropping the
          inner one; the save buttons reach their form by `form=` instead.
        */}
        <div mix={barStyle}>
          {id === undefined ? null : (
            <form
              action={routes.customers.archive.href({ id })}
              method="post"
              mix={archiveFormStyle}
            >
              <CsrfField />
              <input name="archived" type="hidden" value={customer?.archived ? '' : 'true'} />
              <button mix={[ghostButton, archiveButtonStyle]} type="submit">
                {customer?.archived ? 'Vrátit z archivu' : 'Archivovat odběratele'}
              </button>
            </form>
          )}

          <a
            href={
              id === undefined
                ? routes.customers.index.href()
                : routes.customers.details.href({ id })
            }
            mix={secondaryButton}
          >
            Zrušit
          </a>
          <button form={FORM_ID} mix={primaryButton} type="submit">
            {id === undefined ? 'Založit odběratele' : 'Uložit změny'}
          </button>
        </div>
      </Layout>
    )
  }
}
