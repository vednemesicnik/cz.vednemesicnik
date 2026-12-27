import type { Handle } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'

import { DRAG_FORM_ID } from './public/board-drag/drag-marks.ts'
import { SEEN_FIELD, TO_FIELD, VERSION_FIELD } from './tasks/public/task-form-fields.ts'

/**
 * The one form every drop on a board is sent by: `BoardDrag` gives it the address and the fields,
 * and the board stays where it is scrolled to. Without the script nothing sends it.
 */
export function DragForm(_handle: Handle) {
  return () => (
    <form data-rmx-reset-scroll="false" hidden id={DRAG_FORM_ID} method="post">
      <CsrfField />
      {[VERSION_FIELD, TO_FIELD, SEEN_FIELD].map((name) => (
        <input key={name} name={name} type="hidden" value="" />
      ))}
    </form>
  )
}
