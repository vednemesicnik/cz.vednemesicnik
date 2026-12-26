import type { Handle } from 'remix/component'
import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'

import type { Board } from '../../data/boards.server.ts'
import { routes } from '../../routes.ts'
import { CLOSING_TEXT } from './board-words.ts'

/** The question before a board is closed for good (`20c`); focus starts on _Zpět_. */
export function ClosingDialog(handle: Handle<{ board: Board }>) {
  return () => {
    let { key, name } = handle.props.board
    let settings = routes.settings.index.href()

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{`Zavřít nástěnku ${name}?`}</DialogTitle>
        <DialogBody>
          <DialogText>{CLOSING_TEXT}</DialogText>
        </DialogBody>
        <DialogActionsForm
          action={routes.settings.boards.close.href({ key })}
          {...returnMark(settings)}
        >
          <DialogCancel autofocus href={settings}>
            Zpět
          </DialogCancel>
          <Button size="sm" tone="danger" type="submit">
            Zavřít nástěnku
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}
