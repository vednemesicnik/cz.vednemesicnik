import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import {
  REMOVE_PERSON_CONFIRM_LABEL,
  REMOVE_PERSON_TEXT,
  REMOVE_PERSON_TITLE,
  REMOVE_PERSON_WEB_TEXT,
} from '../../domain/roster-list.ts'
import { PersonForm, type PersonFormProps } from './public/person-form.tsx'

/** _Přidat člověka_ (`16e`) or _Upravit člověka_ (`16f`), as typed or as stored. */
export type PersonDialogView = { form: Omit<PersonFormProps, 'csrfToken'>; title: string }

export type RemovePersonView = {
  action: string
  cancelHref: string
  emails: readonly string[]
  /** Whether the web's page of the newsroom shows the person, and so will lose them. */
  isOnWeb: boolean
  name: string
}

export function PersonFormDialog(handle: Handle<{ view: PersonDialogView }>) {
  return () => {
    let { form, title } = handle.props.view
    return (
      <Dialog maxWidth="500px">
        <DialogTitle>{title}</DialogTitle>
        <PersonForm {...form} csrfToken={getCsrfToken(getContext())} />
      </Dialog>
    )
  }
}

const personStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  overflowWrap: 'anywhere',
  '& > strong': { color: 'var(--text-primary)', fontWeight: 600 },
})

/**
 * `16i`: whose record goes, by the name and the addresses that tell two namesakes apart. Focus
 * starts on the way back, so Enter on arrival never erases anybody.
 */
export function RemovePersonDialog(handle: Handle<{ view: RemovePersonView }>) {
  return () => {
    let { action, cancelHref, emails, isOnWeb, name } = handle.props.view
    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{REMOVE_PERSON_TITLE}</DialogTitle>
        <DialogBody>
          <DialogText>
            <span mix={personStyle}>
              <strong>{name}</strong>
              {emails.map((email) => (
                <EmailAddress email={email} />
              ))}
            </span>
          </DialogText>
          {REMOVE_PERSON_TEXT.map((paragraph) => (
            <DialogText>{paragraph}</DialogText>
          ))}
          {isOnWeb ? <DialogText>{REMOVE_PERSON_WEB_TEXT}</DialogText> : null}
        </DialogBody>
        <DialogActionsForm action={action} {...returnMark(cancelHref)}>
          <DialogCancel autofocus href={cancelHref}>
            Zrušit
          </DialogCancel>
          <Button size="sm" tone="danger" type="submit">
            {REMOVE_PERSON_CONFIRM_LABEL}
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}
