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
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import {
  PENDING_SCOPE_MARK,
  PendingSubmit,
} from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RadioRowDetail } from '@vednemesicnik/ui/public/radio-row-detail/component.tsx'
import { RadioRowGroup } from '@vednemesicnik/ui/public/radio-row-group/component.tsx'
import { RadioRowTag } from '@vednemesicnik/ui/public/radio-row-tag/component.tsx'
import { RadioRow } from '@vednemesicnik/ui/public/radio-row/component.tsx'
import { SearchField } from '@vednemesicnik/ui/public/search-field/component.tsx'
import { SEARCH_WHILE_TYPING_MARK } from '@vednemesicnik/ui/public/search-form.ts'
import { summaryTitle } from '../../domain/public/article-form.ts'
import { peopleCount, STATE_LABELS } from '../../domain/roster-list.ts'
import type { RosterPerson } from '../../domain/roster.ts'
import {
  ASSIGN_PENDING_LABEL,
  ASSIGN_SUBMIT_LABEL,
  ASSIGN_TEXT,
  ASSIGN_TITLE,
  FIND_HINT,
  FIND_LABEL,
  moreFoundText,
  NO_EMAILS,
  NO_PERSON_MESSAGE,
  NOBODY_FOUND_TEXT,
  PERSON_LEGEND,
  rolesLine,
} from '../../domain/suggestion-list.ts'
import type { ListView } from './list-address.ts'
import { SUGGESTION_EMAIL_FIELD, SUGGESTION_PERSON_FIELD } from './suggestion-fields.ts'

/** The dialog's own search; `q` is the list's, which stays under it. */
export const FIND_PARAM = 'find'

export type AssignDialogView = {
  action: string
  cancelHref: string
  /** The person the server checks: the only namesake, or nobody. */
  chosenId: string | null
  email: string
  find: string
  isMissing: boolean
  /** How many more people the search finds. */
  more: number
  people: readonly RosterPerson[]
  /** Where the search is sent, without a query of its own. */
  searchAction: string
  view: ListView
}

const FORM_ID = 'assign-form'
const PEOPLE_ID = 'assign-people'

/* Around the choices and the buttons, so a sent choice is locked while its form waits. */
const scopeStyle = css({ display: 'contents' })

const noteStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: 0,
})

/**
 * _Přidat e-mail někomu ze soupisky_ (`16q`): to whom on the roster the proposal's address belongs.
 * The search and the choice are two forms, so Enter in the search never assigns; the choices belong
 * to the form of the dialog's buttons by its id.
 */
export function AssignDialog(handle: Handle<{ view: AssignDialogView }>) {
  return () => {
    let {
      action,
      cancelHref,
      chosenId,
      email,
      find,
      isMissing,
      more,
      people,
      searchAction,
      view: { query, state },
    } = handle.props.view
    return (
      <Dialog maxWidth="500px">
        <DialogTitle>{ASSIGN_TITLE}</DialogTitle>
        <div {...PENDING_SCOPE_MARK} mix={scopeStyle}>
          <DialogBody>
            {isMissing ? (
              <div autofocus tabIndex={-1}>
                <Callout tone="error">
                  <CalloutTitle>{summaryTitle(1)}</CalloutTitle>
                  <CalloutList>
                    <li>
                      <a href={`#${PEOPLE_ID}`}>{PERSON_LEGEND}</a>
                    </li>
                  </CalloutList>
                </Callout>
              </div>
            ) : null}
            <DialogText>
              {ASSIGN_TEXT.before}
              <EmailAddress email={email} />
              {ASSIGN_TEXT.after}
            </DialogText>
            <form action={searchAction} method="get" {...SEARCH_WHILE_TYPING_MARK}>
              {state === 'newsroom' ? null : <input name="state" type="hidden" value={state} />}
              {query === '' ? null : <input name="q" type="hidden" value={query} />}
              <SearchField
                hint={FIND_HINT}
                isBlankSent
                isFocused={!isMissing}
                isLabelShown
                label={FIND_LABEL}
                name={FIND_PARAM}
                query={find}
                resultText={
                  people.length === 0 ? NOBODY_FOUND_TEXT : `${peopleCount(people.length + more)}.`
                }
              />
            </form>
            <FieldGroup
              error={isMissing ? NO_PERSON_MESSAGE : undefined}
              id={PEOPLE_ID}
              tabIndex={-1}
            >
              <FieldGroupLegend>{PERSON_LEGEND}</FieldGroupLegend>
              {people.length === 0 ? (
                <p mix={noteStyle}>{NOBODY_FOUND_TEXT}</p>
              ) : (
                <RadioRowGroup>
                  {people.map((person) => (
                    <RadioRow
                      defaultChecked={person.id === chosenId}
                      form={FORM_ID}
                      key={person.id}
                      name={SUGGESTION_PERSON_FIELD}
                      value={person.id}
                    >
                      <span>{person.name}</span>
                      {person.isInNewsroom ? null : (
                        <RadioRowTag>{STATE_LABELS.former}</RadioRowTag>
                      )}
                      <RadioRowDetail>{rolesLine(person.roles)}</RadioRowDetail>
                      {person.emails.length === 0 ? (
                        <RadioRowDetail>{NO_EMAILS}</RadioRowDetail>
                      ) : (
                        person.emails.map((address) => (
                          <RadioRowDetail>
                            <EmailAddress email={address} />
                          </RadioRowDetail>
                        ))
                      )}
                    </RadioRow>
                  ))}
                </RadioRowGroup>
              )}
              {more === 0 ? null : <p mix={noteStyle}>{moreFoundText(more)}</p>}
            </FieldGroup>
          </DialogBody>
          <DialogActionsForm action={action} id={FORM_ID} {...returnMark(cancelHref)}>
            <input name={SUGGESTION_EMAIL_FIELD} type="hidden" value={email} />
            <PendingSubmit
              cancel={{ href: cancelHref, label: 'Zpět' }}
              label={ASSIGN_SUBMIT_LABEL}
              pendingLabel={ASSIGN_PENDING_LABEL}
            />
          </DialogActionsForm>
        </div>
      </Dialog>
    )
  }
}
