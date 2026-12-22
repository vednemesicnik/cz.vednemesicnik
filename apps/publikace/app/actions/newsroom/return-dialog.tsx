import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { CalloutList } from '@vednemesicnik/ui/public/callout-list/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import {
  PENDING_SCOPE_MARK,
  PendingSubmit,
} from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RadioRowDetail } from '@vednemesicnik/ui/public/radio-row-detail/component.tsx'
import { RadioRowGroup } from '@vednemesicnik/ui/public/radio-row-group/component.tsx'
import { RadioRow } from '@vednemesicnik/ui/public/radio-row/component.tsx'
import { summaryTitle } from '../../domain/public/article-form.ts'
import { EDITORIAL_BOARD_URL } from '../../domain/roster-list.ts'
import {
  NOBODY_RETURNS_MESSAGE,
  otherEmailsLabel,
  outsideSinceLine,
  RETURN_LABEL,
  RETURN_PENDING_LABEL,
  RETURN_TEXT,
  RETURNING_LEGEND,
  rolesLine,
} from '../../domain/suggestion-list.ts'
import type { Suggestion } from '../../domain/suggestions.ts'
import { EmailList } from './email-list.tsx'
import { SUGGESTION_EMAIL_FIELD, SUGGESTION_PERSON_FIELD } from './suggestion-fields.ts'

export type ReturnDialogView = {
  action: string
  cancelHref: string
  isMissing: boolean
  suggestion: Suggestion
}

const FORM_ID = 'return-form'
const PEOPLE_ID = 'return-people'

/* Around the choices and the buttons, so a sent choice is locked while its form waits. */
const scopeStyle = css({ display: 'contents' })

/**
 * _Vrátit do redakce_ of an address more people outside the newsroom have (`16v`): which one of them
 * returns. Checked is only the one whose name alone a contribution carries.
 */
export function ReturnDialog(handle: Handle<{ view: ReturnDialogView }>) {
  return () => {
    let {
      action,
      cancelHref,
      isMissing,
      suggestion: { email, formerHolders, returning },
    } = handle.props.view
    return (
      <Dialog maxWidth="500px">
        <DialogTitle>{RETURN_LABEL}</DialogTitle>
        <div {...PENDING_SCOPE_MARK} mix={scopeStyle}>
          <DialogBody>
            {isMissing ? (
              <div autofocus tabIndex={-1}>
                <Callout tone="error">
                  <CalloutTitle>{summaryTitle(1)}</CalloutTitle>
                  <CalloutList>
                    <li>
                      <a href={`#${PEOPLE_ID}`}>{RETURNING_LEGEND}</a>
                    </li>
                  </CalloutList>
                </Callout>
              </div>
            ) : null}
            <DialogText>
              {RETURN_TEXT.before}
              <EmailAddress email={email} />
              {RETURN_TEXT.afterEmail}
              <Link href={EDITORIAL_BOARD_URL} rel="noopener" target="_blank">
                {RETURN_TEXT.link}
                <NewTabMark />
              </Link>
              {RETURN_TEXT.after}
            </DialogText>
            <FieldGroup
              error={isMissing ? NOBODY_RETURNS_MESSAGE : undefined}
              id={PEOPLE_ID}
              tabIndex={-1}
            >
              <FieldGroupLegend>{RETURNING_LEGEND}</FieldGroupLegend>
              <RadioRowGroup>
                {formerHolders.map((person, index) => {
                  let otherEmails = person.emails.filter((other) => other !== email)
                  return (
                    <RadioRow
                      autofocus={!isMissing && index === 0 ? true : undefined}
                      defaultChecked={!isMissing && person === returning}
                      form={FORM_ID}
                      key={person.id}
                      name={SUGGESTION_PERSON_FIELD}
                      value={person.id}
                    >
                      <span>{person.name}</span>
                      <RadioRowDetail>{outsideSinceLine(person)}</RadioRowDetail>
                      <RadioRowDetail>{rolesLine(person.roles)}</RadioRowDetail>
                      {otherEmails.length === 0 ? null : (
                        <RadioRowDetail>
                          {otherEmailsLabel(otherEmails.length)}: <EmailList emails={otherEmails} />
                        </RadioRowDetail>
                      )}
                    </RadioRow>
                  )
                })}
              </RadioRowGroup>
            </FieldGroup>
          </DialogBody>
          <DialogActionsForm action={action} id={FORM_ID} {...returnMark(cancelHref)}>
            <input name={SUGGESTION_EMAIL_FIELD} type="hidden" value={email} />
            <PendingSubmit
              cancel={{ href: cancelHref, label: 'Zrušit' }}
              label={RETURN_LABEL}
              pendingLabel={RETURN_PENDING_LABEL}
            />
          </DialogActionsForm>
        </div>
      </Dialog>
    )
  }
}
