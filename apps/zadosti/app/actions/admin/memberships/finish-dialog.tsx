import type { Handle } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../../routes.ts'
import { dialogFormStyle } from '../../../ui/dialog-form-style.ts'
import { type OpenedRequest, requestHref } from '../requests/queue-view.ts'

export type FinishDialogProps = { name: string; opened: OpenedRequest }

/**
 * _Dokončit bez e-mailu_ (`23h`): the last check before an admitted application is deleted though
 * the applicant was not told. Focus starts on _Zrušit_, so Enter on arrival deletes nothing.
 */
export function FinishDialog(handle: Handle<FinishDialogProps>) {
  return () => {
    let { name, opened } = handle.props
    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{tied`Dokončit bez e-mailu?`}</DialogTitle>
        <form
          action={requestHref(opened, routes.admin.memberships.finish)}
          method="post"
          mix={dialogFormStyle}
        >
          <CsrfField />
          <DialogBody>
            <DialogText>
              {tied`Žadatel: `}
              <strong>{name}</strong>
            </DialogText>
            <DialogText>
              {tied`Dejte žadateli vědět jinak. Aplikace mu e-mail o přijetí nepošle. Přijetí zůstane v tabulce členů a prohlášení na sdíleném disku.`}
            </DialogText>
            <DialogText>
              <strong>{tied`V aplikaci se smaže přihláška i kopie prohlášení.`}</strong>{' '}
              {tied`Smazání nejde vrátit.`}
            </DialogText>
          </DialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{
                hasFocus: true,
                href: requestHref(opened),
                label: 'Zrušit',
              }}
              label={tied`Dokončit a smazat`}
              pendingLabel={tied`Maže se…`}
              tone="danger"
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
