import type { Handle } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  ACCEPT_FIELDS,
  acceptChoices,
  type AcceptForm,
  NEW_PERSON,
} from '../../../domain/acceptance-form.ts'
import type { RosterLookup } from '../../../domain/roster.ts'
import { routes } from '../../../routes.ts'
import { dialogFormStyle } from '../../../ui/dialog-form-style.ts'
import { GivenText } from './given-text.tsx'
import { OtherNameFacts } from './other-name-facts.tsx'
import { PersonChoice } from './person-choice.tsx'
import { RoleChoice } from './role-choice.tsx'
import { currentRoles, standingText } from './roster-words.ts'
import { type OpenedRequest, requestHref } from '../requests/queue-view.ts'

/** Why the dialog is here again, or not for the first time; in each nothing was written. */
export type AcceptNotice =
  /** Somebody else matches than the dialog showed (`22j`). */
  | 'changed'
  /** An earlier attempt nobody confirmed turned out not to be on the roster (`22l`). */
  | 'not-written'
  /** Publikace refused the call (`22j`). */
  | 'refused'

export type AcceptDialogProps = {
  applicant: { email: string; name: string }
  form: AcceptForm
  /** An earlier attempt nobody confirmed is being finished (`22l`). */
  isFinishing: boolean
  lookup: RosterLookup
  notice: AcceptNotice | null
  opened: OpenedRequest
  /** Publikace's roster, or `null` where no roster is set. */
  rosterHref: string | null
}

function Notice(handle: Handle<{ notice: AcceptNotice }>) {
  return () => {
    switch (handle.props.notice) {
      case 'changed':
        return (
          <Callout tone="error">
            <CalloutTitle>{tied`Soupiska se mezitím změnila`}</CalloutTitle>
            {tied`Zkontrolujte, koho přijímáte, a odešlete přijetí znovu. Nic se nezapsalo.`}
          </Callout>
        )
      case 'not-written':
        return (
          <Callout tone="info">
            <CalloutTitle>{tied`Přijetí se napoprvé nezapsalo`}</CalloutTitle>
            {tied`Vyberte znovu, co se má zapsat.`}
          </Callout>
        )
      case 'refused':
        return (
          <Callout tone="error">
            <CalloutTitle>{tied`Přijetí se nezapsalo`}</CalloutTitle>
            {tied`Zkuste to znovu. Publikace zápis nepřijala. Nic se nezměnilo a e-mail neodešel.`}
          </Callout>
        )
    }
  }
}

/**
 * _Přijmout do redakce_: whom the roster gets and in which roles (`22d`, `22e`, `22n`). A single choice
 * is a sentence, not a question. The form carries everybody it showed, so the server notices a
 * roster that changed since (`22j`).
 */
export function AcceptDialog(handle: Handle<AcceptDialogProps>) {
  return () => {
    let { applicant, form, isFinishing, lookup, notice, opened, rosterHref } = handle.props
    let { errors, values } = form
    let { ids, only } = acceptChoices(lookup)
    let onlyPerson = lookup.people.find(({ id }) => id === only) ?? null
    let isOtherName = onlyPerson?.match === 'email'
    let isFailed = notice === 'changed' || notice === 'refused'
    /* On the message after a failed send, on the warning of another name at first, on the first field
       to fill or mend otherwise. */
    let isWarningFocused = !isFailed && isOtherName && errors.roles === undefined
    let isPersonFocused =
      !isFailed && only === null && (errors.person !== undefined || errors.roles === undefined)

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>
          {isFinishing ? tied`Dokončit přijetí` : tied`Přijmout do redakce`}
        </DialogTitle>
        {/* A whole page loads (`data-rmx-document`): drawn within the page, the dialog that asks again
            would keep the person chosen before, whom the server no longer has chosen. */}
        <form
          action={requestHref(opened, routes.admin.enrolments.accept)}
          data-rmx-document
          method="post"
          mix={dialogFormStyle}
          noValidate
        >
          <CsrfField />
          {lookup.people.map(({ id }) => (
            <input key={id} name={ACCEPT_FIELDS.seen} type="hidden" value={id} />
          ))}
          {only === null ? null : <input name={ACCEPT_FIELDS.person} type="hidden" value={only} />}
          <DialogBody>
            {notice === null ? null : isFailed ? (
              <div autofocus role="alert" tabIndex={-1}>
                <Notice notice={notice} />
              </div>
            ) : (
              <Notice notice={notice} />
            )}
            {only === NEW_PERSON ? (
              <DialogText>
                {tied`V soupisce redakce není nikdo se stejným jménem ani e-mailem. Vznikne nový záznam se jménem ${applicant.name}. V redakci od dneška.`}
              </DialogText>
            ) : null}
            {onlyPerson === null ? null : isOtherName ? (
              <OtherNameFacts
                applicant={applicant}
                isFocused={isWarningFocused}
                namesakes={lookup.people.filter(({ match }) => match === 'name')}
                owner={onlyPerson}
                rosterHref={rosterHref}
              />
            ) : (
              <>
                <DialogText>{tied`Stejné jméno i stejný e-mail v soupisce redakce`}</DialogText>
                <GivenText
                  lines={[standingText(onlyPerson), currentRoles(onlyPerson)]}
                  name={onlyPerson.name}
                />
              </>
            )}
            {only === null ? (
              <>
                <DialogText>
                  {tied`V soupisce redakce už je stejné jméno, ale e-mail z přihlášky tam nikdo nemá.`}
                </DialogText>
                <PersonChoice
                  applicantEmail={applicant.email}
                  applicantName={applicant.name}
                  choice={values.choice}
                  isFocused={isPersonFocused}
                  isMissing={errors.person !== undefined}
                  offered={ids}
                  people={lookup.people}
                />
              </>
            ) : null}
            <RoleChoice
              chosenIds={values.roleIds}
              isFocused={!isFailed && !isPersonFocused && !isWarningFocused}
              isMissing={errors.roles !== undefined}
              person={only === null ? 'several' : onlyPerson}
              roles={lookup.roles}
            />
            <DialogText>
              {tied`Rozhodnutí nejde později změnit. E-mail o přijetí se odešle na `}
              <EmailAddress email={applicant.email} />.
            </DialogText>
          </DialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{ href: requestHref(opened), label: 'Zrušit' }}
              label={tied`Přijmout a poslat e-mail`}
              pendingLabel={tied`Zapisuje se přijetí…`}
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
