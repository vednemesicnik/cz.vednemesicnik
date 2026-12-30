import type { PersonNames } from '@vednemesicnik/server-kit/person-names.server.ts'
import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { Customer } from '../../../domain/customer.ts'
import { formatDate } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency, lineTotal } from '../../../domain/public/money.ts'
import type { RecurrenceFormErrors, RecurrenceFormValues } from '../../../domain/recurrence-form.ts'
import { readSchedule } from '../../../domain/recurrence-form.ts'
import type { RecurrencePlan } from '../../../domain/recurrence.ts'
import {
  expandRecurringDescription,
  nextIssueOn,
  upcomingIssueDates,
} from '../../../domain/recurrence.ts'
import { routes } from '../../../routes.ts'
import { Choice } from '../../../ui/choice.tsx'
import { CsrfField } from '../../../ui/csrf-field.tsx'
import { fieldHintStyle } from '../../../ui/field.tsx'
import type { LayoutEditor } from '../../../ui/layout-editor.ts'
import { OldLook } from '../../../ui/old-look/component.tsx'
import { ghostButton, primaryButton, secondaryButton } from '../../../ui/public/button.ts'
import { footRule } from '../../../ui/public/divider/component.tsx'
import { focusRing } from '../../../ui/public/focus.ts'
import { inputStyle } from '../../../ui/public/input-style.ts'
import { invoices as invoiceCount } from '../../../ui/public/plurals.ts'
import {
  describeEnd,
  describePlan,
  markExamples,
  periodLabel,
  planState,
  previewPlan,
  summariseRecurrence,
} from '../../../ui/recurrence-labels.ts'
import { quietBandStyle } from './quiet-band-style.ts'
import { CustomerBanners } from '../customer-banners.tsx'
import { CustomerLayout } from '../customer-layout.tsx'
import { RuleMark, RuleMarks } from './rule-marks.tsx'
import { RecurrenceItemsIsland } from './public/recurrence-items-island.tsx'

/**
 * A customer's standing orders: the panel of rules, and the one being worked on.
 *
 * The design's split, and its reason — the rules do not stack above the detail, they get
 * their own column, so that at ten rules the thing being looked at is still on screen.
 * Ended and paused rules stay in the panel with a tag rather than disappearing into a
 * filter, because "why did the invoices stop" is the question this section exists to
 * answer.
 *
 * ## The panel is the editor, not a preview of one
 *
 * `1i` gives the rule and its editor the same address, and the note says why: *"každé
 * číslo, které se dole vypisuje […] má nad sebou ovladač, který ho určuje"*. A read-only
 * twin of this screen would be the same eleven figures with the controls taken away, and
 * the round trip to get them back would be a step nobody wanted.
 *
 * The exception is a rule that is over. `1k`: *"Neaktivní pravidlo je historie, ne
 * formulář."* An ended rule — and any rule belonging to a customer in the archive — is
 * shown as the record it now is, with the footer gone because there is nothing to save.
 */

const FORM_ID = 'recurrence-form'
const STATE_FORM_ID = 'recurrence-state-form'

const columnsStyle = css({
  alignItems: 'start',
  display: 'grid',
  gap: '24px',
  gridTemplateColumns: '292px minmax(0, 1fr)',

  '@media (max-width: 900px)': {
    gridTemplateColumns: 'minmax(0, 1fr)',
  },
})

const panelStyle = css({ display: 'flex', flexDirection: 'column', gap: '10px' })

const ruleListStyle = css({ display: 'flex', flexDirection: 'column', gap: '3px' })

const ruleStyle = css({
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-text)',
  columnGap: '10px',
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  padding: '9px 11px',
  rowGap: '2px',
  textDecoration: 'none',

  /* Grey, not accent: here a row is a record you open, not a choice you take. */
  '&:hover': {
    background: 'var(--color-hover-quiet)',
  },

  /* Outside, because this list does not scroll — `ruleListStyle` has no `overflow`, so
     nothing clips the ring. The rule that is current renders as a `div` and is not
     focusable; every other one is an anchor and is. */
  ...focusRing,

  '&[aria-current="true"]': {
    background: 'var(--color-surface-raised)',
    boxShadow: 'var(--shadow-sm)',
  },
})

const ruleNameStyle = css({ fontSize: 'var(--font-size-xs)', lineHeight: 'var(--line-height-xs)' })
const ruleCurrentNameStyle = css({
  fontSize: 'var(--font-size-xs)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-xs)',
})
const ruleMetaStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  gridColumn: '1 / -1',
  lineHeight: 'var(--line-height-2xs)',
})

const detailStyle = css({
  background: 'var(--color-surface)',
  border: '1px solid var(--color-divider)',
  borderRadius: 'var(--radius-lg)',
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
  padding: '18px 20px',
})

const detailHeadStyle = css({
  alignItems: 'baseline',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
})

const kickerStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-3xs)',
  lineHeight: 'var(--line-height-3xs)',
  marginBottom: '7px',
})

const mutedStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

const factsStyle = css({
  alignItems: 'baseline',
  display: 'grid',
  fontSize: 'var(--font-size-xs)',
  gap: '8px 20px',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  lineHeight: 'var(--line-height-xs)',
})

const lineStyle = css({
  borderBottom: '1px solid var(--color-divider)',
  display: 'grid',
  fontSize: 'var(--font-size-xs)',
  gap: '14px',
  gridTemplateColumns: 'minmax(0, 1fr) 60px 90px 110px',
  lineHeight: 'var(--line-height-xs)',
  padding: '9px 0',
})

/* The edge above it is `footRule`'s — the `18/14` this carried was the card's rhythm between
   sections leaking into the line, and `Navigace a hlášky → Oddělovač` measures the line at `14/12`. */
const footerStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
})

const introStyle = css({ maxWidth: '660px' })

const tagStyle = css({
  border: '1px solid var(--color-neutral-300)',
  background: 'var(--color-neutral-100)',
  borderRadius: 'var(--radius-pill)',
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 500,
  lineHeight: 'var(--line-height-2xs)',
  padding: '3px 9px',
  whiteSpace: 'nowrap',
})

/* `ruleStyle` is a grid, and a grid stretches its children: without this the pill takes the
   height of however many lines the rule's name wrapped to, and a 999px radius turns that
   into an ellipse. Not on `tagStyle` itself — its other two call sites sit in a flex row
   that aligns on the baseline, which `start` would override. */
const ruleTagStyle = [tagStyle, css({ alignSelf: 'start' })] as const

const fieldStyle = css({ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: 0 })

const labelStyle = css({
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const errorStyle = css({
  color: 'var(--color-danger-ink)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

const errorSummaryStyle = css({
  background: 'var(--color-danger-fill)',
  border: '1px solid var(--color-danger-line)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-danger-ink)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  marginBottom: '18px',
  padding: '13px 15px',

  '& > ul': { margin: 0, paddingLeft: '17px' },
})

const endRowStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
  marginTop: '9px',
})

/* Sits between the section heading and the table it explains, so no rule of its own. */
const carriedStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: '-2px 0 9px',
  maxWidth: '620px',
})

const previewRowStyle = css({
  alignItems: 'baseline',
  borderTop: '1px solid var(--color-divider)',
  display: 'flex',
  gap: '10px',
  marginTop: '11px',
  paddingTop: '11px',
})

const stateToggleStyle = css({
  background: 'var(--color-surface)',
  border: '1px solid var(--color-line-control)',
  borderRadius: '10px',
  display: 'inline-flex',
  gap: '2px',
  marginLeft: 'auto',
  padding: '3px',
})

const stateOptionStyle = css({
  borderRadius: '7px',
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 500,
  lineHeight: 'var(--line-height-xs)',
  minHeight: '26px',
  padding: '4px 10px',
  whiteSpace: 'nowrap',
})

/* The whole of the switch keeps one height: with the text's line and its padding the button
   would stand taller than `minHeight`. */
const stateButtonStyle = css({ height: '26px' })

const stateCurrentStyle = css({
  background: 'var(--color-surface-raised)',
  boxShadow: 'var(--shadow-sm)',
  color: 'var(--color-text)',
})

const PERIOD_OPTIONS = [
  { label: 'Měsíčně', value: 'monthly' },
  { label: 'Čtvrtletně', value: 'quarterly' },
  { label: 'Pololetně', value: 'half-yearly' },
  { label: 'Ročně', value: 'yearly' },
]

const OUTCOME_OPTIONS = [
  { label: 'Vystavená faktura', value: 'issued' },
  { label: 'Koncept ke kontrole', value: 'draft' },
]

const END_OPTIONS = [
  { label: 'Po počtu faktur', value: 'after-count' },
  { label: 'K datu', value: 'on-date' },
  { label: 'Bez konce', value: 'when-switched-off' },
]

const START_HINT =
  'Den v měsíci i kotva periody — od tohoto dne se počítají další termíny. Když má měsíc míň dní, vystaví se poslední den měsíce.'

export type RecurrencePageProps = {
  customer: Customer
  editor: LayoutEditor
  /** Only ever read when `values` is set — a record has nothing to be wrong with. */
  errors: RecurrenceFormErrors
  personNames: PersonNames
  plans: RecurrencePlan[]
  /** The rule being worked on, or null while a new one is being written. */
  selected: RecurrencePlan | null
  /**
   * The invoice this unsaved rule took its lines from — the design's `1h`.
   *
   * It changes the shape of the panel rather than only decorating it: the lines came
   * across already and are not edited here, so what is left on screen are the two answers
   * the invoice could not give. Null for a rule written from nothing, and for every saved
   * rule, which has no source any more — the copy was taken once.
   */
  source: Invoice | null
  today: Temporal.PlainDate
  /** The MJ column's offer, from Nastavení → Měrné jednotky. */
  units: string[]
  /**
   * The form in the right-hand panel, or null when that panel is a record rather than a
   * form — an ended rule, an archived customer, or the empty state.
   */
  values: RecurrenceFormValues | null
}

export function RecurrencePage(handle: Handle<RecurrencePageProps>) {
  return () => {
    let { customer, editor, errors, plans, selected, source, today, units } = handle.props
    let values = handle.props.values

    let editing = values !== null
    let empty = plans.length === 0 && !editing

    return (
      <CustomerLayout
        current="recurrence"
        customer={customer}
        editor={editor}
        recurrenceCount={plans.length}
        title={`Opakování — ${customer.name}`}
      >
        <CustomerBanners customer={customer} plans={plans} today={today} />
        <OldLook>
          {/*
          Where the rules stand used to be the grey line under the heading. That slot is
          gone — the block carries only what every customer always has — so the sentence
          became this tab's own band, which is where anything about the rules belongs.
        */}
          {plans.length === 0 ? null : (
            <div mix={quietBandStyle}>
              <span>{summariseRecurrence(plans, today)}</span>
            </div>
          )}

          {/*
          A customer with no rules is asked the question instead — `RecurrenceStartPage`,
          the design's `1f`. What is left here is the one case that has nothing to ask:
          an archived customer, who is not going to be given a standing order today.
        */}
          {empty ? (
            <div mix={introStyle}>
              <h2>Zatím žádné opakování</h2>
              <p mix={mutedStyle}>
                Vraťte odběratele z archivu — pak lze založit pravidlo opakování.
              </p>
            </div>
          ) : (
            <>
              {values !== null && errors.form.length > 0 ? (
                <div mix={errorSummaryStyle} role="alert">
                  <ul>
                    {errors.form.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div mix={columnsStyle}>
                <div mix={panelStyle}>
                  {customer.archived ? null : (
                    <a
                      href={routes.customers.recurrence.new.href({ id: customer.id })}
                      mix={selected === null && editing ? primaryButton : secondaryButton}
                      style={{ alignSelf: 'start' }}
                    >
                      Nové opakování
                    </a>
                  )}

                  <div mix={ruleListStyle}>
                    {selected === null && editing ? (
                      <div aria-current="true" mix={ruleStyle}>
                        <span mix={ruleCurrentNameStyle}>
                          {values?.name === '' ? 'Nové opakování' : values?.name}
                        </span>
                        <span mix={ruleTagStyle}>neuloženo</span>
                      </div>
                    ) : null}

                    {plans.map((plan) => (
                      <a
                        aria-current={plan.id === selected?.id ? 'true' : undefined}
                        href={routes.customers.recurrence.rule.href({
                          id: customer.id,
                          planId: plan.id,
                        })}
                        key={plan.id}
                        mix={ruleStyle}
                      >
                        <span mix={plan.id === selected?.id ? ruleCurrentNameStyle : ruleNameStyle}>
                          {plan.name}
                        </span>
                        <Marker plan={plan} today={today} />
                        <span mix={ruleMetaStyle}>{describePlan(plan)}</span>
                      </a>
                    ))}
                  </div>
                </div>

                {values === null ? (
                  selected === null ? null : (
                    <RuleRecord
                      customer={customer}
                      personNames={handle.props.personNames}
                      plan={selected}
                      today={today}
                    />
                  )
                ) : (
                  <form
                    action={
                      selected === null
                        ? routes.customers.recurrence.create.href({ id: customer.id })
                        : routes.customers.recurrence.update.href({
                            id: customer.id,
                            planId: selected.id,
                          })
                    }
                    id={FORM_ID}
                    method="post"
                  >
                    <CsrfField />
                    <RuleEditor
                      customer={customer}
                      errors={errors}
                      personNames={handle.props.personNames}
                      plan={selected}
                      source={source}
                      today={today}
                      units={units}
                      values={values}
                    />
                  </form>
                )}
              </div>

              {values === null ? null : (
                <EditorFooter
                  customer={customer}
                  plan={selected}
                  ready={readSchedule(values) !== null}
                />
              )}
            </>
          )}
        </OldLook>
      </CustomerLayout>
    )
  }
}

/**
 * The editable panel — the design's `1i`.
 *
 * The order is the design's and it is the order the answers depend on each other in: the
 * rhythm, the day it hangs off, what the day produces, what gets billed, and only then how
 * it stops — because "zbývá 12 z 12 · poslední 1. 7. 2027" cannot be read until the four
 * above it have been answered.
 */
function RuleEditor(
  handle: Handle<{
    customer: Customer
    errors: RecurrenceFormErrors
    personNames: PersonNames
    plan: RecurrencePlan | null
    source: Invoice | null
    today: Temporal.PlainDate
    /** The MJ column's offer, carried down from the page. */
    units: string[]
    values: RecurrenceFormValues
  }>,
) {
  return () => {
    let { customer, errors, personNames, plan, source, today, units, values } = handle.props

    /*
     * The dates under the controls read the controls, not the store — that is the whole
     * argument for one screen. Only the three that make a schedule, so a name somebody has
     * just cleared does not take the calendar with it.
     */
    let schedule = readSchedule(values)
    let preview = schedule === null ? null : previewPlan(schedule, plan)
    let upcoming = preview === null ? [] : upcomingIssueDates(preview, today, 3)
    let firstIssue = upcoming[0] ?? null

    return (
      <div mix={detailStyle}>
        <div mix={detailHeadStyle}>
          <div>
            <div
              style={{
                fontSize: 'var(--font-size-sm)',
                fontWeight: 600,
                lineHeight: 'var(--line-height-sm)',
              }}
            >
              {plan === null ? 'Nové opakování' : plan.name}
            </div>
            <div mix={mutedStyle}>
              {plan !== null
                ? plan.issued === 0
                  ? 'zatím nic nevystavilo'
                  : `vystavilo ${invoiceCount(plan.issued)}`
                : source === null
                  ? 'nic se nevystaví, dokud neuložíte'
                  : `obsah převzat z faktury ${source.number ?? ''} · nic se nevystaví, dokud neuložíte`}
            </div>
          </div>

          {plan === null ? (
            <span mix={tagStyle} style={{ marginLeft: 'auto' }}>
              neuloženo
            </span>
          ) : (
            <PlanStateToggle paused={plan.paused !== null} />
          )}
        </div>

        {/*
          Which invoice this came from, carried so a refused save comes back saying so.
          It changes nothing else: a rule started from a document offers exactly what one
          started from nothing offers, because arriving by the shorter road is no reason to
          be given a smaller editor.
        */}
        {source === null ? null : <input name="from" type="hidden" value={source.id} />}

        <label mix={fieldStyle} for="recurrence-name">
          <span mix={labelStyle}>Název pravidla</span>
          <input
            aria-describedby={errors.name === undefined ? undefined : 'recurrence-name-error'}
            aria-invalid={errors.name === undefined ? undefined : 'true'}
            id="recurrence-name"
            mix={inputStyle}
            name="name"
            style={{ fontSize: 'var(--font-size-xs)', lineHeight: 'var(--line-height-xs)' }}
            type="text"
            value={values.name}
          />
          {errors.name === undefined ? null : (
            <span id="recurrence-name-error" mix={errorStyle}>
              {errors.name}
            </span>
          )}
        </label>

        <div mix={fieldStyle}>
          <span mix={labelStyle}>Perioda</span>
          <Choice label="Perioda" name="period" options={PERIOD_OPTIONS} value={values.period} />
          {errors.period !== undefined ? (
            <span mix={errorStyle}>{errors.period}</span>
          ) : source === null ? null : (
            <span mix={fieldHintStyle}>Z faktury ji vyčíst nelze — vyberte ji.</span>
          )}
        </div>

        <label mix={fieldStyle} for="recurrence-starts-on" style={{ maxWidth: '340px' }}>
          <span mix={labelStyle}>První vystavení</span>
          <input
            aria-invalid={errors.startsOn === undefined ? undefined : 'true'}
            class="num"
            id="recurrence-starts-on"
            mix={inputStyle}
            name="startsOn"
            type="date"
            value={values.startsOn}
          />
          {errors.startsOn === undefined ? (
            <span mix={fieldHintStyle}>{START_HINT}</span>
          ) : (
            <span mix={errorStyle}>{errors.startsOn}</span>
          )}
        </label>

        <div mix={fieldStyle}>
          <span mix={labelStyle}>Co v ten den vznikne</span>
          <Choice
            label="Co v ten den vznikne"
            name="outcome"
            options={OUTCOME_OPTIONS}
            value={values.outcome}
          />
          <span mix={fieldHintStyle}>
            {customer.email === '' ? (
              'Odběratel nemá e‑mail, takže vystavená faktura zůstane k odeslání ručně.'
            ) : (
              <>
                Vystavená faktura půjde e‑mailem na <span class="num">{customer.email}</span>.
              </>
            )}
          </span>
        </div>

        <label mix={fieldStyle} for="recurrence-order" style={{ maxWidth: '340px' }}>
          <span mix={labelStyle}>Číslo objednávky</span>
          <input
            class="num"
            id="recurrence-order"
            mix={inputStyle}
            name="orderNumber"
            style={{ fontSize: 'var(--font-size-xs)', lineHeight: 'var(--line-height-xs)' }}
            type="text"
            value={values.orderNumber}
          />
          <span mix={fieldHintStyle}>
            {source === null
              ? 'Vytiskne se na každou fakturu, kterou pravidlo vystaví. Až ji vystřídá nová objednávka, přepíšete ji tady — platí od nejbližšího vystavení. Už vystavené faktury nesou to číslo, se kterým odešly.'
              : `Převzato z faktury ${source.number ?? ''}. Vytiskne se na každou fakturu, kterou pravidlo vystaví.`}
          </span>
        </label>

        <div>
          <div mix={kickerStyle}>Položky každé faktury</div>
          {source === null ? null : (
            <p mix={carriedStyle}>
              Řádky přišly z faktury {source.number ?? ''} a od téhle chvíle patří pravidlu —
              přepsaná cena tady se na tu fakturu nevrátí. Splatnost a adresu bere pravidlo od
              odběratele.
            </p>
          )}
          {/*
            Server-rendered here too, then hydrated in place — so there is no second copy
            of this markup. Before hydration the add/remove buttons are ordinary submits.
          */}
          <RecurrenceItemsIsland
            marks={markExamples(firstIssue, preview?.period ?? null)}
            rowErrors={values.items.map((_row, index) => errors.items[index] ?? {})}
            rows={values.items.map((item, index) => ({ ...item, key: `row-${index}` }))}
            units={units}
          />

          <div mix={previewRowStyle}>
            <span mix={kickerStyle} style={{ flex: 'none', marginBottom: 0 }}>
              {firstIssue === null ? 'Náhled' : `Náhled ${firstIssue.day}. ${firstIssue.month}.`}
            </span>
            <span style={{ fontSize: 'var(--font-size-xs)', lineHeight: 'var(--line-height-xs)' }}>
              {firstIssue === null || preview === null
                ? '—'
                : expandRecurringDescription(
                    values.items[0]?.description ?? '',
                    firstIssue,
                    preview.period,
                  )}
              {/*
                A description copied from an invoice usually carries a month written out in
                full — "Vedení kroužku — červen" — which will still say červen next August.
                The preview cannot show that going wrong, because it looks right; so it says
                so instead, and only where there is a reason to.
              */}
              {source === null || (values.items[0]?.description ?? '').includes('{') ? null : (
                <div mix={mutedStyle}>
                  Bez značky vyjde tenhle text na každé faktuře stejně — co z faktury přišlo, se
                  samo měnit nebude.
                </div>
              )}
            </span>
          </div>
        </div>

        <div mix={fieldStyle}>
          <span mix={labelStyle}>Opakování skončí</span>
          <Choice
            label="Opakování skončí"
            name="end.kind"
            options={END_OPTIONS}
            value={values.endKind}
          />

          {/*
            All three endings stay on screen with only the chosen one lit, which is what
            the design draws — and it is why the boxes keep what was typed in them even
            when nothing will read it. Flipping to "K datu" and back must not eat the count.
          */}
          <div mix={endRowStyle} style={{ opacity: values.endKind === 'after-count' ? 1 : 0.45 }}>
            <input
              aria-label="Počet faktur"
              class="num"
              inputmode="numeric"
              mix={inputStyle}
              name="end.count"
              style={{ minHeight: '30px', textAlign: 'end', width: '72px' }}
              type="text"
              value={values.endCount}
            />
            <span
              mix={mutedStyle}
              style={{ fontSize: 'var(--font-size-xs)', lineHeight: 'var(--line-height-xs)' }}
            >
              faktur
              {preview !== null && preview.end.kind === 'after-count'
                ? ` · ${describeEnd(preview, today)}`
                : ''}
            </span>
          </div>
          {errors.endCount === undefined ? null : <span mix={errorStyle}>{errors.endCount}</span>}

          <div mix={endRowStyle} style={{ opacity: values.endKind === 'on-date' ? 1 : 0.45 }}>
            <input
              aria-label="Datum konce"
              class="num"
              mix={inputStyle}
              name="end.on"
              style={{ minHeight: '30px', width: '150px' }}
              type="date"
              value={values.endOn}
            />
            <span
              mix={mutedStyle}
              style={{ fontSize: 'var(--font-size-xs)', lineHeight: 'var(--line-height-xs)' }}
            >
              k datu
            </span>
          </div>
          {errors.endOn === undefined ? null : <span mix={errorStyle}>{errors.endOn}</span>}
        </div>

        <div>
          <div mix={kickerStyle}>Nejbližší vystavení</div>
          {preview === null ? (
            <div mix={mutedStyle}>Doplňte periodu a první vystavení — rozvrh se dopočítá.</div>
          ) : upcoming.length === 0 ? (
            <div mix={mutedStyle}>Žádné — takhle nastavené pravidlo už nic nevystaví.</div>
          ) : (
            <div style={{ fontSize: 'var(--font-size-xs)', lineHeight: 'var(--line-height-xs)' }}>
              {upcoming.map((date, index) => (
                <span key={date.toString()}>
                  {index === 0 ? null : ' · '}
                  <span class="num">{formatDate(date)}</span>
                </span>
              ))}
              <div mix={mutedStyle}>{describeEnd(preview, today)}</div>
            </div>
          )}
        </div>

        {plan === null ? null : <RuleMarks personNames={personNames} plan={plan} />}
      </div>
    )
  }
}

/**
 * Zapnuto / Pozastaveno, as two things and not one.
 *
 * The current state is a label; the other one is a submit that belongs to a form somewhere
 * else on the page. Pausing is not part of saving the rule and must not travel with it —
 * *"saving a changed price must not […] restart a paused plan"* — and the `form` attribute
 * is what lets the control sit where the design puts it without nesting one form inside
 * another.
 */
function PlanStateToggle(handle: Handle<{ paused: boolean }>) {
  return () => {
    let { paused } = handle.props

    return (
      <div aria-label="Stav pravidla" mix={stateToggleStyle} role="group">
        {paused ? (
          <button
            form={STATE_FORM_ID}
            mix={[ghostButton, stateOptionStyle, stateButtonStyle]}
            type="submit"
          >
            Zapnuto
          </button>
        ) : (
          <span mix={[stateOptionStyle, stateCurrentStyle]}>Zapnuto</span>
        )}
        {paused ? (
          <span mix={[stateOptionStyle, stateCurrentStyle]}>Pozastaveno</span>
        ) : (
          <button
            form={STATE_FORM_ID}
            mix={[ghostButton, stateOptionStyle, stateButtonStyle]}
            type="submit"
          >
            Pozastaveno
          </button>
        )}
      </div>
    )
  }
}

/**
 * The bar under the editor: the way out, the way to save, and the one destructive act that
 * makes sense for this rule.
 *
 * A rule that has issued nothing is deleted, not ended — ending it would leave a record of
 * something that never happened. Once it has written an invoice the choice reverses, and
 * the repository enforces the same rule from its own side.
 */
function EditorFooter(
  handle: Handle<{
    customer: Customer
    plan: RecurrencePlan | null
    /** Whether the answers so far make a schedule — what a draft's footer reports on. */
    ready: boolean
  }>,
) {
  return () => {
    let { customer, plan, ready } = handle.props

    return (
      <>
        {plan === null ? null : (
          <form
            action={
              plan.paused === null
                ? routes.customers.recurrence.pause.href({ id: customer.id, planId: plan.id })
                : routes.customers.recurrence.resume.href({ id: customer.id, planId: plan.id })
            }
            id={STATE_FORM_ID}
            method="post"
          >
            <CsrfField />
          </form>
        )}

        <div mix={[footRule, footerStyle]}>
          {plan !== null ? null : (
            <>
              <a
                href={routes.customers.recurrence.index.href({ id: customer.id })}
                mix={ghostButton}
                style={{ paddingInline: 0 }}
              >
                Zahodit koncept
              </a>
              {/*
                The design disables Save until the schedule is answered. Here it stays
                live and this line does the telling instead: a button that only wakes up
                once JavaScript has watched you type is a dead end on a page that never
                ran any, and pressing it puts the same two messages beside the two fields.
              */}
              <span mix={mutedStyle}>
                {ready
                  ? 'Rozvrh je hotový — uložením pravidlo začne platit.'
                  : 'Chybí perioda a první vystavení.'}
              </span>
            </>
          )}

          {plan === null ? null : plan.issued === 0 ? (
            <>
              <form
                action={routes.customers.recurrence.delete.href({
                  id: customer.id,
                  planId: plan.id,
                })}
                method="post"
              >
                <CsrfField />
                <button
                  mix={ghostButton}
                  style={{ color: 'var(--color-danger-ink)' }}
                  type="submit"
                >
                  Smazat pravidlo
                </button>
              </form>
              <span mix={mutedStyle}>nikdy nic nevystavilo, takže po něm nezůstane stopa</span>
            </>
          ) : (
            <>
              <form
                action={routes.customers.recurrence.end.href({
                  id: customer.id,
                  planId: plan.id,
                })}
                method="post"
              >
                <CsrfField />
                <button
                  mix={ghostButton}
                  style={{ color: 'var(--color-danger-ink)' }}
                  type="submit"
                >
                  Ukončit opakování
                </button>
              </form>
              <span mix={mutedStyle}>přestane vystavovat a zůstane v seznamu jako ukončené</span>
            </>
          )}

          {/* A draft already has its way out on the left; two of them would be one too many. */}
          {plan === null ? null : (
            <a
              href={routes.customers.detail.href({ id: customer.id })}
              mix={secondaryButton}
              style={{ marginLeft: 'auto' }}
            >
              Zrušit
            </a>
          )}
          <button
            form={FORM_ID}
            mix={primaryButton}
            style={plan === null ? { marginLeft: 'auto' } : undefined}
            type="submit"
          >
            {plan === null ? 'Uložit opakování' : 'Uložit změny'}
          </button>
        </div>
      </>
    )
  }
}

/**
 * A rule that is over, or one belonging to a customer in the archive: the record, not the
 * form.
 *
 * `1k` is explicit about the difference, and about what replaces the footer — nothing to
 * save, so no bar; what stays is what the rule said and, when it never wrote anything, the
 * one way to be rid of it.
 */
function RuleRecord(
  handle: Handle<{
    customer: Customer
    personNames: PersonNames
    plan: RecurrencePlan
    today: Temporal.PlainDate
  }>,
) {
  return () => {
    let { customer, personNames, plan, today } = handle.props
    let stopped = plan.ended ?? plan.paused

    let upcoming = upcomingIssueDates(plan, today, 3)
    let state = planState(plan, today)

    return (
      <div>
        <div mix={detailStyle}>
          <div mix={detailHeadStyle}>
            <div>
              <div
                style={{
                  fontSize: 'var(--font-size-sm)',
                  fontWeight: 600,
                  lineHeight: 'var(--line-height-sm)',
                }}
              >
                {plan.name}
              </div>
              <div mix={mutedStyle}>
                {stopped !== null ? (
                  <>
                    {plan.ended === null ? 'pozastaveno ' : 'ukončeno '}
                    <RuleMark mark={stopped} personNames={personNames} />
                  </>
                ) : plan.issued === 0 ? (
                  'zatím nic nevystavilo'
                ) : (
                  `vystavilo ${invoiceCount(plan.issued)}`
                )}
              </div>
            </div>
            {state === null ? null : (
              <span mix={tagStyle} style={{ marginLeft: 'auto' }}>
                {state}
              </span>
            )}
          </div>

          <div
            mix={mutedStyle}
            style={{ fontSize: 'var(--font-size-xs)', lineHeight: 'var(--line-height-xs)' }}
          >
            {customer.archived
              ? 'Nastavení se dá číst, ale ne měnit, dokud je odběratel v archivu. Pravidlo si pamatuje periodu, první vystavení i položky.'
              : 'Ukončené pravidlo zůstává jako záznam o tom, odkud přišly jeho faktury. Měnit se už nedá.'}
          </div>

          <div mix={factsStyle}>
            <span mix={mutedStyle}>Perioda</span>
            <span>{periodLabel(plan.period)}</span>
            <span mix={mutedStyle}>První vystavení</span>
            <span class="num">{formatDate(plan.startsOn)}</span>
            <span mix={mutedStyle}>Co vzniklo</span>
            <span>{plan.outcome === 'issued' ? 'Vystavená faktura' : 'Koncept ke kontrole'}</span>
            <span mix={mutedStyle}>Opakování skončí</span>
            <span>{describeEnd(plan, today)}</span>
          </div>

          <div>
            <div mix={kickerStyle}>Položky každé faktury</div>
            {plan.items.map((item) => (
              <div key={item.position} mix={lineStyle}>
                <span>{expandRecurringDescription(item.description, today, plan.period)}</span>
                <span class="num" style={{ textAlign: 'end' }}>
                  {item.quantity}
                </span>
                <span class="num" style={{ textAlign: 'end' }}>
                  {formatAmountWithCurrency(item.unitPrice)}
                </span>
                <span class="num" style={{ fontWeight: 600, textAlign: 'end' }}>
                  {formatAmountWithCurrency(lineTotal(item.quantity, item.unitPrice))}
                </span>
              </div>
            ))}
          </div>

          {plan.ended !== null ? null : (
            <div>
              <div mix={kickerStyle}>Nejbližší vystavení</div>
              {upcoming.length === 0 ? (
                <div mix={mutedStyle}>Žádné — pravidlo je vyčerpané.</div>
              ) : (
                <div
                  style={{ fontSize: 'var(--font-size-xs)', lineHeight: 'var(--line-height-xs)' }}
                >
                  {upcoming.map((date, index) => (
                    <span key={date.toString()}>
                      {index === 0 ? null : ' · '}
                      <span class="num">{formatDate(date)}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <RuleMarks personNames={personNames} plan={plan} />
        </div>

        {plan.issued > 0 ? null : (
          <div mix={[footRule, footerStyle]}>
            <form
              action={routes.customers.recurrence.delete.href({
                id: customer.id,
                planId: plan.id,
              })}
              method="post"
            >
              <CsrfField />
              <button mix={ghostButton} style={{ color: 'var(--color-danger-ink)' }} type="submit">
                Smazat pravidlo
              </button>
            </form>
            <span mix={mutedStyle}>nikdy nic nevystavilo, takže po něm nezůstane stopa</span>
          </div>
        )}
      </div>
    )
  }
}

/** The panel's right-hand column: the next date, or the word that replaced it. */
function Marker(handle: Handle<{ plan: RecurrencePlan; today: Temporal.PlainDate }>) {
  return () => {
    let { plan, today } = handle.props
    let state = planState(plan, today)
    if (state !== null) return <span mix={ruleTagStyle}>{state}</span>

    let next = nextIssueOn(plan, today)
    return next === null ? null : (
      <span class="num" mix={mutedStyle}>
        {formatDate(next)}
      </span>
    )
  }
}
