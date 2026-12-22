import { createController } from 'remix/router'

import type { SignedInUntilCookie } from '../../auth/session.server.ts'
import { requireEditor } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { addPersonAction, newPersonAction } from './add-person.ts'
import { askAssignSuggestionAction, assignSuggestionAction } from './assign-suggestion.ts'
import { askConfirmSuggestionAction, confirmSuggestionAction } from './confirm-suggestion.ts'
import { dismissSuggestionAction } from './dismiss-suggestion.ts'
import { askEditPersonAction, editPersonAction } from './edit-person.ts'
import { askImportAction, importAction } from './import-people.tsx'
import { askRemovePersonAction, removePersonAction } from './remove-person.ts'
import { askReturnSuggestionAction, returnSuggestionAction } from './return-suggestion.ts'
import { setStateAction } from './set-state.ts'
import { showListAction } from './show-list.ts'

/** `/newsroom/…`: the newsroom roster, the editors-in-chief's alone (`16a`–`16x`). */
export default function createNewsroomController(signedInUntil: SignedInUntilCookie) {
  return createController(routes.newsroom, {
    middleware: [requireEditor(signedInUntil)],
    actions: {
      index: showListAction,
      new: newPersonAction,
      add: addPersonAction,
      askImport: askImportAction,
      import: importAction,
      askEdit: askEditPersonAction,
      edit: editPersonAction,
      setState: setStateAction,
      askRemove: askRemovePersonAction,
      remove: removePersonAction,
      askConfirm: askConfirmSuggestionAction,
      confirm: confirmSuggestionAction,
      askAssign: askAssignSuggestionAction,
      assign: assignSuggestionAction,
      dismiss: dismissSuggestionAction,
      askReturn: askReturnSuggestionAction,
      returnPerson: returnSuggestionAction,
    },
  })
}
