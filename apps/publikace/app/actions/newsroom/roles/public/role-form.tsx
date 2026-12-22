import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { CalloutList } from '@vednemesicnik/ui/public/callout-list/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { summaryTitle } from '../../../../domain/public/article-form.ts'
import {
  type CheckedRole,
  checkRole,
  ROLE_FIELD_HINTS,
  ROLE_FIELD_LABELS,
  type RoleFieldError,
  type RoleFieldKey,
  type RoleInput,
} from '../../../../domain/public/role-form.ts'

/** The names the server reads the form by. */
export const ROLE_NAME_FIELD = 'name'
export const ROLE_WEB_LABEL_FIELD = 'webLabel'
export const ROLE_SEEN_NAME_FIELD = 'seenName'
export const ROLE_SEEN_WEB_LABEL_FIELD = 'seenWebLabel'

export type RoleFormProps = {
  action: string
  cancelHref: string
  confirmLabel: string
  csrfToken: string
  errors: readonly RoleFieldError[]
  /** That whoever has the role keeps it under another name; `null` when nobody has it. */
  note: string | null
  pendingLabel: string
  /** The role as the form first showed it, which the answer checks; `null` for a new one. */
  seen: CheckedRole | null
  values: RoleInput
}

/** The id of a field an error's link leads to. */
function fieldId(key: RoleFieldKey): string {
  return `role-${key}`
}

const SUMMARY_ID = 'role-summary'

const formStyle = css({ display: 'contents' })

/**
 * The form of a role with its errors (`17c`). In the browser it checks the fields by the server's
 * own rules before anything is sent; without the runtime it is an ordinary form.
 */
export const RoleForm = clientEntry(
  import.meta.url,
  function RoleForm(handle: Handle<RoleFormProps>) {
    let errors: readonly RoleFieldError[] = handle.props.errors
    let shownErrors = handle.props.errors
    let form: HTMLFormElement | null = null
    let summary: HTMLElement | null = null

    function onSubmit(event: Event): void {
      if (form === null) return
      let data = new FormData(form)
      let check = checkRole({
        name: String(data.get(ROLE_NAME_FIELD) ?? ''),
        webLabel: String(data.get(ROLE_WEB_LABEL_FIELD) ?? ''),
      })
      errors = check.ok ? [] : check.errors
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
      let errorFor = (key: RoleFieldKey) => errors.find((error) => error.key === key)?.message

      return (
        <form
          action={props.action}
          method="post"
          {...returnMark(props.cancelHref)}
          mix={[
            formStyle,
            on<HTMLFormElement, 'submit'>('submit', onSubmit),
            ref((node) => {
              form = node as HTMLFormElement
            }),
          ]}
          noValidate
        >
          <input name="_csrf" type="hidden" value={props.csrfToken} />
          {props.seen === null ? null : (
            <>
              <input name={ROLE_SEEN_NAME_FIELD} type="hidden" value={props.seen.name} />
              <input name={ROLE_SEEN_WEB_LABEL_FIELD} type="hidden" value={props.seen.webLabel} />
            </>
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
                        <a href={`#${fieldId(error.key)}`}>{ROLE_FIELD_LABELS[error.key]}</a>
                      </li>
                    ))}
                  </CalloutList>
                </Callout>
              </div>
            )}
            {props.note === null ? null : <DialogText>{props.note}</DialogText>}
            <RequiredLegend />
            <Field
              error={errorFor('name')}
              hint={ROLE_FIELD_HINTS.name}
              id={fieldId('name')}
              isRequired
            >
              <FieldLabel>{ROLE_FIELD_LABELS.name}</FieldLabel>
              <FieldInput
                autocomplete="off"
                autofocus={props.errors.length === 0 ? true : undefined}
                defaultValue={props.values.name}
                name={ROLE_NAME_FIELD}
              />
            </Field>
            <Field
              error={errorFor('web-label')}
              hint={ROLE_FIELD_HINTS['web-label']}
              id={fieldId('web-label')}
              isRequired
            >
              <FieldLabel>{ROLE_FIELD_LABELS['web-label']}</FieldLabel>
              <FieldInput
                autocomplete="off"
                defaultValue={props.values.webLabel}
                name={ROLE_WEB_LABEL_FIELD}
              />
            </Field>
          </DialogBody>
          <DialogActions>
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
