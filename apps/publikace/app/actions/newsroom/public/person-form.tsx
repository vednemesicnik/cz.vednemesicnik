import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutList } from '@vednemesicnik/ui/public/callout-list/component.tsx'
import { CalloutParts } from '@vednemesicnik/ui/public/callout-parts/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { Check } from '@vednemesicnik/ui/public/check/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import {
  PENDING_WAIT_EVENT,
  PendingSubmit,
} from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RepeatedFieldHead } from '@vednemesicnik/ui/public/repeated-field-head/component.tsx'
import { RepeatedFields } from '@vednemesicnik/ui/public/repeated-fields/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { summaryTitle } from '../../../domain/public/article-form.ts'
import {
  ADD_EMAIL_LABEL,
  checkPerson,
  emailLabel,
  EMAILS_HINT,
  EMAILS_LEGEND,
  INVALID_DATE_MESSAGE,
  JOINED_ON_LABEL,
  NAME_LABEL,
  type PersonFieldError,
  type PersonFieldKey,
  personFieldLabel,
  type PersonInput,
  REMOVE_EMAIL_LABEL,
  removeEmailName,
  ROLES_HINT,
  ROLES_LEGEND,
} from '../../../domain/public/roster-form.ts'

/** The names the server reads the form by; an address and a role stand in it once for each. */
export const PERSON_NAME_FIELD = 'name'
export const PERSON_ROLE_FIELD = 'role'
export const PERSON_EMAIL_FIELD = 'email'
export const PERSON_JOINED_ON_FIELD = 'joinedOn'

export type PersonFormProps = {
  action: string
  cancelHref: string
  confirmLabel: string
  csrfToken: string
  dateHint: string
  errors: readonly PersonFieldError[]
  /** The proposal the form came from, whose address is said and not typed (`16p`); `null` without one. */
  suggestion: {
    /** The first of `values.emails`. */
    email: string
    /** What the confirmation does, its `link` opening the web's page at `linkHref`. */
    lead: { after: string; before: string; link: string; linkHref: string }
    nameHint: string | null
    /** What the contributions say of the roles, before the hint. */
    roleNote: string | null
  } | null
  /** The number of the address the server's answer starts on, after it added or took one away. */
  focusedEmail: number | null
  /**
   * The state of the person edited, with why the web does not show them, if it does not, and the
   * last change (`16f`); `null` for a new one.
   */
  head: { lastChange: string; note: string | null; state: string } | null
  pendingLabel: string
  roles: readonly { id: string; name: string }[]
  /** When the record the form shows was last changed, which the answer checks. */
  shownAt: string | null
  /** The day in Prague, the last one a person can have joined on. */
  today: string
  values: PersonInput
}

/** The id of a field an error's link leads to. */
function fieldId(key: PersonFieldKey): string {
  return `person-${key}`
}

/**
 * Whether the date is typed only in part or does not exist, as 31. 2. The browser sends such a
 * field as empty, which would clear the stored day without a word.
 */
function hasUnfinishedDate(form: HTMLFormElement): boolean {
  let field = form.elements.namedItem(PERSON_JOINED_ON_FIELD)
  return field instanceof HTMLInputElement && field.validity.badInput
}

const SUMMARY_ID = 'person-summary'

const formStyle = css({ display: 'contents' })

const defaultSubmitStyle = css({ display: 'none' })

const headStyle = css({
  alignItems: 'flex-start',
  color: 'var(--text-secondary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: 'var(--font-size-sm)',
  gap: '6px',
})

/* The note goes under the tag where the dialog has no room for it beside. */
const stateStyle = css({ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: '8px' })

const givenEmailStyle = css({
  borderRadius: 'var(--radius-sm)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: '15px',
  gap: '6px',
  lineHeight: 1.45,

  '&:focus-visible': { boxShadow: 'var(--focus-shadow)', outline: 'none' },
})

const givenEmailLabelStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-medium)',
})

/* In the web's order, one under another: two columns of the dialog would wrap the longest name,
   and its two lines would read as two roles. On a phone the rows' own height parts them. */
const rolesStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',

  '@media (max-width: 767.98px)': { gap: 0 },
})

/**
 * The form of a person on the roster (`16e`, `16f`) or proposed for it (`16p`), with its errors
 * (`16g`).
 *
 * In the browser it checks the fields by the server's own rules before anything is sent, keeps the
 * summary on top and adds and removes addresses without a round trip. Without the runtime it is an
 * ordinary form, whose _Přidat e-mail_ and _Odebrat_ the server answers by drawing it again.
 */
export const PersonForm = clientEntry(
  import.meta.url,
  function PersonForm(handle: Handle<PersonFormProps>) {
    let emails = handle.props.values.emails.map((value, index) => ({ key: index + 1, value }))
    let nextKey = emails.length + 1
    let errors: readonly PersonFieldError[] = handle.props.errors
    let shownErrors = handle.props.errors
    let isPending = false
    let form: HTMLFormElement | null = null
    let summary: HTMLElement | null = null

    function focusEmail(number: number): void {
      handle.queueTask(() => document.getElementById(fieldId(`email-${number}`))?.focus())
    }

    function addEmail(): void {
      emails = [...emails, { key: nextKey++, value: '' }]
      handle.update()
      focusEmail(emails.length)
    }

    function removeEmail(key: number): void {
      let index = emails.findIndex((email) => email.key === key)
      emails = emails.filter((email) => email.key !== key)
      /* The numbers the errors go by have moved. */
      errors = []
      handle.update()
      /* Focus to the field that took its place, or the last one, never to nothing. */
      focusEmail(Math.min(index + 1, emails.length))
    }

    function onSubmit(event: Event): void {
      if (form === null) return
      let data = new FormData(form)
      let check = checkPerson(
        {
          emails: data.getAll(PERSON_EMAIL_FIELD).map(String),
          joinedOn: String(data.get(PERSON_JOINED_ON_FIELD) ?? ''),
          name: String(data.get(PERSON_NAME_FIELD) ?? ''),
          roleIds: data.getAll(PERSON_ROLE_FIELD).map(String),
        },
        handle.props.today,
      )
      errors = check.ok ? [] : check.errors
      if (hasUnfinishedDate(form)) {
        errors = [...errors, { key: 'joined-on', message: INVALID_DATE_MESSAGE }]
      }
      handle.update()
      if (errors.length === 0) return
      event.preventDefault()
      handle.queueTask(() => summary?.focus())
    }

    return () => {
      let props = handle.props
      if (props.errors !== shownErrors) {
        shownErrors = props.errors
        errors = props.errors
        if (errors.length > 0) handle.queueTask(() => summary?.focus())
      }
      let errorFor = (key: PersonFieldKey) => {
        let message = errors.find((error) => error.key === key)?.message
        /* In a new tab, so what is typed stays while the address is freed there. */
        return typeof message === 'object' ? <CalloutParts parts={message} /> : message
      }

      return (
        <form
          action={props.action}
          method="post"
          {...returnMark(props.cancelHref)}
          mix={[
            formStyle,
            on<HTMLFormElement, 'submit'>('submit', onSubmit),
            ref((node, signal) => {
              form = node as HTMLFormElement
              form.addEventListener(
                PENDING_WAIT_EVENT,
                (event) => {
                  isPending = (event as CustomEvent<boolean>).detail
                  handle.update()
                },
                { signal },
              )
            }),
          ]}
          noValidate
        >
          {/* Enter submits through the first submit button, which would otherwise be _Odebrat_. */}
          <button
            aria-hidden="true"
            disabled={isPending}
            mix={defaultSubmitStyle}
            name="intent"
            tabIndex={-1}
            type="submit"
            value="save"
          />
          <input name="_csrf" type="hidden" value={props.csrfToken} />
          {props.shownAt === null ? null : (
            <input name="shownAt" type="hidden" value={props.shownAt} />
          )}
          <DialogBody>
            {errors.length === 0 ? null : (
              <div
                autofocus={props.errors.length > 0 ? true : undefined}
                id={SUMMARY_ID}
                mix={ref((node) => {
                  summary = node as HTMLElement
                })}
                tabIndex={-1}
              >
                <Callout tone="error">
                  <CalloutTitle>{summaryTitle(errors.length)}</CalloutTitle>
                  <CalloutList>
                    {errors.map((error) => (
                      <li key={error.key}>
                        <a href={`#${fieldId(error.key)}`}>
                          {personFieldLabel(error.key, emails.length)}
                        </a>
                      </li>
                    ))}
                  </CalloutList>
                </Callout>
              </div>
            )}
            {props.head === null ? null : (
              <div mix={headStyle}>
                <div mix={stateStyle}>
                  <StatusTag tone="neutral">{props.head.state}</StatusTag>
                  {props.head.note === null ? null : <span>{props.head.note}</span>}
                </div>
                <span>{props.head.lastChange}</span>
              </div>
            )}
            {props.suggestion === null ? null : (
              <DialogText>
                {props.suggestion.lead.before}
                <Link href={props.suggestion.lead.linkHref} rel="noopener" target="_blank">
                  {props.suggestion.lead.link}
                  <NewTabMark />
                </Link>
                {props.suggestion.lead.after}
              </DialogText>
            )}
            <RequiredLegend />
            <Field
              error={errorFor('name')}
              hint={props.suggestion?.nameHint ?? undefined}
              id={fieldId('name')}
              isRequired
            >
              <FieldLabel>{NAME_LABEL}</FieldLabel>
              <FieldInput
                autocomplete="off"
                autofocus={
                  props.errors.length === 0 && props.focusedEmail === null ? true : undefined
                }
                defaultValue={props.values.name}
                name={PERSON_NAME_FIELD}
              />
            </Field>
            <FieldGroup
              error={errorFor('roles')}
              hint={[props.suggestion?.roleNote, ROLES_HINT].filter(Boolean).join(' ')}
              id={fieldId('roles')}
              isRequired
              tabIndex={-1}
            >
              <FieldGroupLegend>{ROLES_LEGEND}</FieldGroupLegend>
              <div mix={rolesStyle}>
                {props.roles.map((role) => (
                  <Check
                    defaultChecked={props.values.roleIds.includes(role.id)}
                    isRow
                    key={role.id}
                    name={PERSON_ROLE_FIELD}
                    value={role.id}
                  >
                    {role.name}
                  </Check>
                ))}
              </div>
            </FieldGroup>
            <FieldGroup hint={EMAILS_HINT} isOptional>
              <FieldGroupLegend>{EMAILS_LEGEND}</FieldGroupLegend>
              <RepeatedFields>
                {emails.map((email, index) => {
                  let number = index + 1
                  let key: PersonFieldKey = `email-${number}`
                  /* The proposal belongs to this address: typed over, the person would be proposed
                     again at once. It takes focus as a field would, and its number once there are
                     more, which the message about a repeated one names. */
                  if (index === 0 && props.suggestion !== null) {
                    return (
                      <div
                        autofocus={props.focusedEmail === number ? true : undefined}
                        id={fieldId(key)}
                        key={email.key}
                        mix={givenEmailStyle}
                        tabIndex={-1}
                      >
                        <input name={PERSON_EMAIL_FIELD} type="hidden" value={email.value} />
                        {emails.length < 2 ? null : (
                          <span mix={givenEmailLabelStyle}>
                            {emailLabel(number, emails.length)}
                          </span>
                        )}
                        <EmailAddress email={email.value} />
                      </div>
                    )
                  }
                  return (
                    <Field error={errorFor(key)} id={fieldId(key)} key={email.key}>
                      <RepeatedFieldHead>
                        <FieldLabel>{emailLabel(number, emails.length)}</FieldLabel>
                        {emails.length < 2 ? null : (
                          <Button
                            aria-label={removeEmailName(number)}
                            disabled={isPending}
                            formNoValidate
                            mix={on('click', (event) => {
                              event.preventDefault()
                              removeEmail(email.key)
                            })}
                            name="intent"
                            size="sm"
                            type="submit"
                            value={`remove-email-${number}`}
                            variant="ghost"
                          >
                            {REMOVE_EMAIL_LABEL}
                          </Button>
                        )}
                      </RepeatedFieldHead>
                      <FieldInput
                        autocomplete="off"
                        autofocus={props.focusedEmail === number ? true : undefined}
                        defaultValue={email.value}
                        name={PERSON_EMAIL_FIELD}
                        type="email"
                      />
                    </Field>
                  )
                })}
                <Button
                  disabled={isPending}
                  formNoValidate
                  mix={on('click', (event) => {
                    event.preventDefault()
                    addEmail()
                  })}
                  name="intent"
                  size="sm"
                  type="submit"
                  value="add-email"
                  variant="outline"
                >
                  {ADD_EMAIL_LABEL}
                </Button>
              </RepeatedFields>
            </FieldGroup>
            <Field
              error={errorFor('joined-on')}
              hint={props.dateHint}
              id={fieldId('joined-on')}
              isOptional
            >
              <FieldLabel>{JOINED_ON_LABEL}</FieldLabel>
              <FieldInput
                defaultValue={props.values.joinedOn}
                max={props.today}
                name={PERSON_JOINED_ON_FIELD}
                type="date"
              />
            </Field>
          </DialogBody>
          <DialogActions>
            {/* No `intent`: the server takes a save without one. */}
            <PendingSubmit
              cancel={{ href: props.cancelHref, label: 'Zrušit' }}
              label={props.confirmLabel}
              pendingLabel={props.pendingLabel}
            />
          </DialogActions>
        </form>
      )
    }
  },
)
