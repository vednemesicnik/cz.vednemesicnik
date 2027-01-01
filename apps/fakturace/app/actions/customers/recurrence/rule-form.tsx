import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RadioGroup } from '@vednemesicnik/ui/public/radio-group/component.tsx'
import { RadioRowDetail } from '@vednemesicnik/ui/public/radio-row-detail/component.tsx'
import { RadioRowGroup } from '@vednemesicnik/ui/public/radio-row-group/component.tsx'
import { RadioRow } from '@vednemesicnik/ui/public/radio-row/component.tsx'
import { Radio } from '@vednemesicnik/ui/public/radio/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle, type RemixNode } from 'remix/component'

import type { Customer } from '../../../domain/customer.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import type { RecurrenceFormErrors, RecurrenceFormValues } from '../../../domain/recurrence-form.ts'
import {
  MOST_ISSUES,
  type RecurrenceOutcome,
  type RecurrencePeriod,
  type RecurrencePlan,
} from '../../../domain/recurrence.ts'
import { routes } from '../../../routes.ts'
import type { LayoutEditor } from '../../../ui/layout-editor.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { periodLabel } from '../../../ui/recurrence-labels.ts'
import { capitalized } from '../capitalized.ts'
import { RuleItemFields } from './public/rule-item-fields.tsx'
import { RuleScheduleCallout } from './public/rule-schedule-callout.tsx'
import { OUTCOMES, SHORT_MONTH } from './rule-page-words.ts'
import { ruleHref } from './rule-record.ts'
import { ruleSchedule } from './rule-schedule.ts'

const PERIODS: RecurrencePeriod[] = ['monthly', 'quarterly', 'half-yearly', 'yearly']
const CHOICES: RecurrenceOutcome[] = ['issued', 'draft']

const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '20px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '28px' })

const fieldsStyle = css({ display: 'flex', flexDirection: 'column', gap: '20px' })

/* The form's default button for Enter in a field, which would otherwise be the first submit in the
   form: _Odebrat_ or a mark. */
const defaultSubmitStyle = css({ display: 'none' })

const dateStyle = css({ maxInlineSize: '304px' })

const countStyle = css({ width: '80px' })

/* The field of one choice stands under it and only while it is chosen, its label under the choice's
   name. */
const endFieldStyle = css({
  display: 'none',
  paddingBottom: '8px',
  paddingInlineStart: '45px',
  '[data-radio-row]:has(:checked) + &': { display: 'block' },
})

const actionsStyle = css({ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: '8px' })

export type RuleFormPageProps = {
  customer: Customer
  editor: LayoutEditor
  errors: RecurrenceFormErrors
  /** The rule being edited; null while a new one is written. */
  plan: RecurrencePlan | null
  /** The invoice a new rule took its items from. */
  source: Invoice | null
  today: Temporal.PlainDate
  /** The units Settings offer. */
  units: string[]
  values: RecurrenceFormValues
}

/** The first refused field, in the order of the page: the focus goes there. */
function firstRefused(errors: RecurrenceFormErrors) {
  if (errors.name !== undefined) return 'name'
  if (errors.period !== undefined) return 'period'
  if (errors.startsOn !== undefined) return 'startsOn'
  if (errors.items.some((item) => Object.keys(item).length > 0)) return 'items'
  if (errors.allItems !== undefined) return 'allItems'
  if (errors.endCount !== undefined) return 'endCount'
  return errors.endOn === undefined ? undefined : 'endOn'
}

/** _Nové pravidlo opakování_ (`1h`), and _Upravit pravidlo opakování_ of one that is there (`1i`). */
export function RuleFormPage(handle: Handle<RuleFormPageProps>) {
  return () => {
    let { customer, editor, errors, plan, source, today, units, values } = handle.props
    let isNew = plan === null
    let title = isNew ? tied`Nové pravidlo opakování` : tied`Upravit pravidlo opakování`
    let backHref =
      plan === null ? routes.customers.recurrence.index.href({ id: customer.id }) : ruleHref(plan)
    let action =
      plan === null
        ? routes.customers.recurrence.create.href({ id: customer.id })
        : routes.customers.recurrence.update.href({ id: customer.id, planId: plan.id })
    let focused = firstRefused(errors)
    let schedule = ruleSchedule(values, plan, today)

    return (
      <Layout editor={editor} hasOwnHead section="customers" title={title}>
        <div mix={columnStyle}>
          <div mix={headStyle}>
            <ParentLink href={backHref}>{plan === null ? customer.name : plan.name}</ParentLink>
            <PageTitle>{title}</PageTitle>
            {source === null ? null : <PageLead>{sourceText(source)}</PageLead>}
          </div>
          {/* The runtime updates the page in place and would leave what another rule's form holds,
              which the browser's Back came from, in the fields of this one. Another key is another
              form. */}
          <form
            action={action}
            data-rmx-document
            data-rmx-key={plan?.id ?? `${customer.id}-${source?.id ?? 'blank'}`}
            method="post"
            mix={formStyle}
            noValidate
          >
            <CsrfField />
            <button aria-hidden="true" mix={defaultSubmitStyle} tabIndex={-1} type="submit" />
            {source === null ? null : <input name="from" type="hidden" value={source.id} />}
            <RequiredLegend />
            <Field
              error={errors.name}
              hint={tied`Podle názvu pravidlo poznáte v seznamu. Na faktuře se nezobrazí.`}
              isRequired
            >
              <FieldLabel>{tied`Název pravidla`}</FieldLabel>
              <FieldInput
                autocomplete="off"
                autofocus={focused === 'name'}
                name="name"
                value={values.name}
              />
            </Field>

            <FormSection title={tied`Kdy a co se vytvoří`}>
              <FieldGroup error={errors.period} isRequired>
                <FieldGroupLegend>Četnost</FieldGroupLegend>
                <RadioGroup>
                  {PERIODS.map((period, index) => (
                    <Radio
                      autofocus={focused === 'period' && index === 0}
                      checked={values.period === period}
                      key={period}
                      name="period"
                      value={period}
                    >
                      {capitalized(periodLabel(period))}
                    </Radio>
                  ))}
                </RadioGroup>
              </FieldGroup>
              <Field
                error={errors.startsOn}
                hint={tied`Od tohoto data se počítají další termíny. ${SHORT_MONTH}`}
                isRequired
              >
                <FieldLabel>{tied`Datum prvního vystavení`}</FieldLabel>
                <FieldInput
                  autofocus={focused === 'startsOn'}
                  mix={dateStyle}
                  name="startsOn"
                  type="date"
                  value={values.startsOn}
                />
              </Field>
              <FieldGroup>
                <FieldGroupLegend>{tied`Co se vytvoří v každém termínu`}</FieldGroupLegend>
                <RadioRowGroup>
                  {CHOICES.map((outcome) => (
                    <RadioRow
                      checked={(values.outcome === 'draft' ? 'draft' : 'issued') === outcome}
                      key={outcome}
                      name="outcome"
                      value={outcome}
                    >
                      {OUTCOMES[outcome].label}
                      <RadioRowDetail>{OUTCOMES[outcome].detail}</RadioRowDetail>
                    </RadioRow>
                  ))}
                </RadioRowGroup>
              </FieldGroup>
            </FormSection>

            <FormSection title="Obsah faktury">
              <Field hint={tied`Číslo se vytiskne na každé faktuře.`} isOptional>
                <FieldLabel>Číslo objednávky</FieldLabel>
                <FieldInput autocomplete="off" name="orderNumber" value={values.orderNumber} />
              </Field>
              <FieldGroup
                autofocus={focused === 'allItems'}
                error={errors.allItems}
                tabIndex={focused === 'allItems' ? -1 : undefined}
              >
                <FieldGroupLegend>Položky</FieldGroupLegend>
                <RuleItemFields
                  errors={errors.items}
                  isFocused={focused === 'items'}
                  items={values.items}
                  rounding={customer.rounding}
                  sample={schedule.sample}
                  units={units}
                />
              </FieldGroup>
            </FormSection>

            <EndFields errors={errors} focused={focused} isNew={isNew} values={values} />

            <RuleScheduleCallout
              callout={schedule.callout}
              scheduleHref={scheduleHref(customer, plan)}
            />
            <div mix={actionsStyle}>
              <PendingSubmit label="Uložit pravidlo" pendingLabel="Ukládá se…" size="md" />
              <ButtonLink href={backHref} tone="neutral" variant="ghost">
                Zpět
              </ButtonLink>
            </div>
          </form>
        </div>
      </Layout>
    )
  }
}

function sourceText({ number, orderNumber }: Invoice): string {
  let what = orderNumber === '' ? 'Položky jsou' : tied`Položky a číslo objednávky jsou`
  return tied`${what} z faktury ${number ?? ''}. Změny v pravidle se na původní faktuře neprojeví.`
}

function scheduleHref(customer: Customer, plan: RecurrencePlan | null): string {
  let href = routes.customers.recurrence.schedule.href({ id: customer.id })
  return plan === null ? href : `${href}?${new URLSearchParams({ plan: plan.id })}`
}

function FormSection(handle: Handle<{ children?: RemixNode; title: string }>) {
  return () => (
    <DetailSection>
      <DetailSectionTitle>{handle.props.title}</DetailSectionTitle>
      <div mix={fieldsStyle}>{handle.props.children}</div>
    </DetailSection>
  )
}

type EndFieldsProps = {
  errors: RecurrenceFormErrors
  focused: string | undefined
  isNew: boolean
  values: RecurrenceFormValues
}

/** _Konec opakování_: the count or the day stands under the choice it belongs to. */
function EndFields(handle: Handle<EndFieldsProps>) {
  return () => {
    let { errors, focused, isNew, values } = handle.props
    let isCount = values.endKind === 'after-count'
    let isDate = values.endKind === 'on-date'

    return (
      <FieldGroup>
        <FieldGroupLegend>{tied`Konec opakování`}</FieldGroupLegend>
        <RadioRowGroup>
          <RadioRow checked={!isCount && !isDate} name="end.kind" value="when-switched-off">
            Bez konce
            <RadioRowDetail>{tied`Pravidlo platí, dokud ho neukončíte.`}</RadioRowDetail>
          </RadioRow>
          <RadioRow checked={isCount} name="end.kind" value="after-count">
            {tied`Po zadaném počtu termínů`}
          </RadioRow>
          <div mix={endFieldStyle}>
            <Field
              error={errors.endCount}
              hint={
                isNew
                  ? tied`Počítá se i termín, kdy vznikne jen koncept.`
                  : tied`Počítá se i termín, kdy vznikne jen koncept. Do počtu zahrňte i proběhlé termíny.`
              }
            >
              <FieldLabel>Počet termínů</FieldLabel>
              <FieldInput
                autocomplete="off"
                autofocus={focused === 'endCount'}
                inputMode="numeric"
                maxLength={String(MOST_ISSUES).length}
                mix={countStyle}
                name="end.count"
                value={values.endCount}
              />
            </Field>
          </div>
          <RadioRow checked={isDate} name="end.kind" value="on-date">
            {tied`K datu`}
          </RadioRow>
          <div mix={endFieldStyle}>
            <Field error={errors.endOn}>
              <FieldLabel>Datum konce</FieldLabel>
              <FieldInput
                autofocus={focused === 'endOn'}
                mix={dateStyle}
                name="end.on"
                type="date"
                value={values.endOn}
              />
            </Field>
          </div>
        </RadioRowGroup>
      </FieldGroup>
    )
  }
}
