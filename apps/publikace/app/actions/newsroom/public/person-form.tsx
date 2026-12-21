import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutList } from '@vednemesicnik/ui/public/callout-list/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { Check } from '@vednemesicnik/ui/public/check/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldRowEnd } from '@vednemesicnik/ui/public/field-row-end/component.tsx'
import { FieldRow } from '@vednemesicnik/ui/public/field-row/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import {
  PENDING_WAIT_EVENT,
  PendingSubmit,
} from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { summaryTitle } from '../../../domain/public/article-form.ts'
import {
  ADD_EMAIL_LABEL,
  checkPerson,
  emailLabel,
  EMAILS_LEGEND,
  JOINED_ON_LABEL,
  NAME_LABEL,
  type PersonFieldError,
  type PersonFieldKey,
  personFieldLabel,
  type PersonInput,
  REMOVE_EMAIL_LABEL,
  removeEmailName,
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
  /** The state and the last change of the person edited (`16f`); `null` for a new one. */
  head: { isInNewsroom: boolean; lastChange: string; state: string } | null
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

const SUMMARY_ID = 'person-summary'

const formStyle = css({ display: 'contents' })

const defaultSubmitStyle = css({ display: 'none' })

const headStyle = css({
  alignItems: 'center',
  color: 'var(--text-secondary)',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: 'var(--font-size-sm)',
  gap: '6px 10px',
})

/* In the web's order, one under another: two columns of the dialog would wrap the longest name,
   and its two lines would read as two roles. On a phone each row is tall enough for a finger. */
const rolesStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',

  '@media (max-width: 767.98px)': {
    gap: 0,
    '& > [data-check]': {
      alignItems: 'center',
      boxSizing: 'border-box',
      minHeight: '44px',
      width: '100%',
    },
    '& > [data-check] > input': { margin: 0 },
  },
})

const emailsStyle = css({ display: 'flex', flexDirection: 'column', gap: '12px' })

/* As tall as the button beside a field, whose middle stands on the input's. */
const removeStyle = css({ marginBottom: '4px' })

/**
 * The form of a person on the roster (`16e`, `16f`), with its errors (`16g`).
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
      handle.update()
      if (check.ok) return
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
      let errorFor = (key: PersonFieldKey) => errors.find((error) => error.key === key)?.message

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
                <StatusTag tone={props.head.isInNewsroom ? 'done' : 'neutral'}>
                  {props.head.state}
                </StatusTag>
                <span>{props.head.lastChange}</span>
              </div>
            )}
            <RequiredLegend />
            <Field error={errorFor('name')} id={fieldId('name')} isRequired>
              <FieldLabel>{NAME_LABEL}</FieldLabel>
              <FieldInput
                autocomplete="off"
                autofocus={props.errors.length === 0 ? true : undefined}
                defaultValue={props.values.name}
                name={PERSON_NAME_FIELD}
              />
            </Field>
            <FieldGroup error={errorFor('roles')} id={fieldId('roles')} isRequired tabIndex={-1}>
              <FieldGroupLegend>{ROLES_LEGEND}</FieldGroupLegend>
              <div mix={rolesStyle}>
                {props.roles.map((role) => (
                  <Check
                    defaultChecked={props.values.roleIds.includes(role.id)}
                    key={role.id}
                    name={PERSON_ROLE_FIELD}
                    value={role.id}
                  >
                    {role.name}
                  </Check>
                ))}
              </div>
            </FieldGroup>
            <FieldGroup isOptional>
              <FieldGroupLegend>{EMAILS_LEGEND}</FieldGroupLegend>
              <div mix={emailsStyle}>
                {emails.map((email, index) => {
                  let number = index + 1
                  let key: PersonFieldKey = `email-${number}`
                  return (
                    <FieldRow key={email.key}>
                      <Field error={errorFor(key)} id={fieldId(key)}>
                        <FieldLabel>{emailLabel(number, emails.length)}</FieldLabel>
                        <FieldInput
                          autocomplete="off"
                          defaultValue={email.value}
                          name={PERSON_EMAIL_FIELD}
                          type="email"
                        />
                      </Field>
                      {emails.length < 2 ? null : (
                        <FieldRowEnd mix={removeStyle}>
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
                        </FieldRowEnd>
                      )}
                    </FieldRow>
                  )
                })}
                <div>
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
                </div>
              </div>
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
