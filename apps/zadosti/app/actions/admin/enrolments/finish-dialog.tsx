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

import { ACCEPT_FIELDS } from '../../../domain/acceptance-form.ts'
import type { Acceptance } from '../../../domain/roster.ts'
import { routes } from '../../../routes.ts'
import { dialogFormStyle } from '../../../ui/dialog-form-style.ts'
import { GivenText } from './given-text.tsx'
import {
  CHOSEN_ROLES_LABEL,
  chosenRoles,
  earlierAcceptance,
  OUTCOME_LABELS,
  ROSTER_LABEL,
} from './roster-words.ts'
import { type OpenedRequest, requestHref } from '../requests/queue-view.ts'

export type FinishDialogProps = {
  acceptance: Acceptance
  /** When the acceptance the roster has was sent, where the app knows it. */
  attemptedAt: Temporal.Instant | null
  contactEmail: string
  /** The person came to refuse the enrolment, which is no longer possible (`22m`). */
  isFromRefusal: boolean
  opened: OpenedRequest
}

/**
 * _Dokončit přijetí_ of an acceptance the roster already has (`22l`): there is nothing to choose,
 * only the decision and its e-mail to finish. Focus starts on _Zrušit_, so Enter on arrival
 * finishes nothing.
 */
export function FinishDialog(handle: Handle<FinishDialogProps>) {
  return () => {
    let { acceptance, attemptedAt, contactEmail, isFromRefusal, opened } = handle.props
    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{tied`Dokončit přijetí`}</DialogTitle>
        <form
          action={requestHref(opened, routes.admin.enrolments.accept)}
          method="post"
          mix={dialogFormStyle}
        >
          <CsrfField />
          <input name={ACCEPT_FIELDS.finish} type="hidden" value="1" />
          <DialogBody>
            {isFromRefusal ? (
              <Callout tone="warning">
                <CalloutTitle>{tied`Nepřijmout už nejde`}</CalloutTitle>
                {tied`Dokončete přijetí. Publikace ho už zapsala a zájemce je v soupisce. E-mail o rozhodnutí zatím neodešel. Pokud zájemce nemá být v redakci, zkontrolujte v Publikaci, že je u něj uvedeno Mimo redakci.`}
              </Callout>
            ) : null}
            <DialogText>
              {tied`Publikace už ${earlierAcceptance(attemptedAt)} zapsala. Platí tehdejší údaje.`}
            </DialogText>
            <GivenText
              lines={[
                tied`${ROSTER_LABEL}: ${OUTCOME_LABELS[acceptance.outcome]}`,
                tied`${CHOSEN_ROLES_LABEL}: ${chosenRoles(acceptance.roles)}`,
              ]}
              name={acceptance.name}
            />
            <DialogText>
              {tied`Po dokončení bude mít přihláška stav Přijato. E-mail o přijetí se odešle na `}
              <EmailAddress email={contactEmail} />
              {tied`. Rozhodnutí nejde později změnit.`}
            </DialogText>
          </DialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{
                hasFocus: true,
                href: requestHref(opened),
                label: 'Zrušit',
              }}
              label={tied`Dokončit a poslat e-mail`}
              pendingLabel={tied`Zapisuje se přijetí…`}
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
