import type { Handle } from 'remix/component'
import { QuestionDialog } from '@vednemesicnik/ui/question-dialog/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'

import type { Board } from '../../data/boards.server.ts'
import { routes } from '../../routes.ts'
import { CLOSING_TEXT } from './board-words.ts'

/** The question before a board is closed for good (`20c`); focus starts on _Zpět_. */
export function ClosingDialog(handle: Handle<{ board: Board }>) {
  return () => {
    let { groupEmail, key, name } = handle.props.board
    return (
      <QuestionDialog
        act="Zavřít nástěnku"
        action={routes.settings.boards.close.href({ key })}
        backHref={routes.settings.index.href()}
        subject={{ email: groupEmail, name }}
      >
        <DialogText>{CLOSING_TEXT}</DialogText>
      </QuestionDialog>
    )
  }
}
