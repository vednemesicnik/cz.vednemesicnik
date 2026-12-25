import type { Handle } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../../routes.ts'
import { dialogFormStyle } from '../../../ui/dialog-form-style.ts'

/**
 * `10x`: whoever fills the application in on somebody else's computer deletes it themselves.
 * Focus starts on _Zrušit_, so Enter on arrival deletes nothing.
 */
export function DiscardDialog(handle: Handle<{ hasFailed: boolean }>) {
  return () => {
    let { hasFailed } = handle.props
    return (
      <Dialog maxWidth="460px">
        <DialogTitle>{tied`Smazat rozepsanou přihlášku?`}</DialogTitle>
        <form action={routes.form.membership.discard.href()} method="post" mix={dialogFormStyle}>
          <DialogBody>
            {hasFailed ? (
              <div autofocus role="alert" tabIndex={-1}>
                <Callout tone="error">
                  {tied`Zkuste přihlášku smazat znovu. Údaje se nepodařilo smazat, zůstávají uložené.`}
                </Callout>
              </div>
            ) : null}
            <DialogText>
              {tied`Smažou se vyplněné údaje i ověření e-mailu. Smazání nejde vrátit.`}
            </DialogText>
            <DialogText>
              {tied`Pokud se budete chtít přihlásit do spolku později, budete muset přihlášku vyplnit znovu a e-mail znovu ověřit.`}
            </DialogText>
          </DialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{
                hasFocus: !hasFailed,
                href: routes.form.membership.signature.href(),
                label: 'Zrušit',
              }}
              label="Smazat přihlášku"
              pendingLabel={tied`Maže se…`}
              tone="danger"
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
