import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { Check } from '@vednemesicnik/ui/public/check/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'

import type { Task } from '../../data/tasks.server.ts'
import { removableSolvers } from '../../domain/solver-removal.ts'
import { routes } from '../../routes.ts'
import { SOLVER_FIELD } from './public/task-form-fields.ts'
import {
  CHECKING_MEMBERSHIP,
  MEMBERSHIP_UNKNOWN,
  removalText,
  removalTitle,
} from './removal-words.ts'
import { TaskDialog } from './task-dialog.tsx'

/** A refused removal: whom the person chose, and why nobody was taken off. */
export type RefusedRemoval = {
  chosenIds: readonly string[]
  /** The error of the choice, or `null` where the membership service did not answer. */
  error: string | null
}

export type RemoveSolversDialogProps = {
  boardKey: string
  groupEmail: string
  personId: string
  refused?: RefusedRemoval
  task: Task
}

const groupEmailStyle = css({ overflowWrap: 'anywhere' })

/* On a phone the rows' own height parts them. */
const choicesStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  overflowWrap: 'anywhere',
  [PHONE]: { gap: 0 },
})

/**
 * _Řešitel už ve skupině není?_ (`14c`): whom to take off the task, one or several. The app asks the
 * membership service only once the form is sent, so the dialog cannot say who has left. A refused
 * choice stays as it was sent.
 */
export function RemoveSolversDialog(handle: Handle<RemoveSolversDialogProps>) {
  return () => {
    let { boardKey, groupEmail, personId, refused, task } = handle.props
    let address = { key: boardKey, number: String(task.number) }
    let offered = removableSolvers(task.solvers, personId)
    let isChosen = (id: string) => refused?.chosenIds.includes(id) ?? offered.length === 1
    let error = refused?.error ?? undefined

    return (
      <TaskDialog
        action={routes.tasks.removeSolvers.href(address)}
        backHref={routes.tasks.show.href(address)}
        isBodyFocused={refused !== undefined}
        pendingLabel={CHECKING_MEMBERSHIP}
        submitLabel="Odebrat"
        title={removalTitle(task.title)}
        version={task.version}
      >
        {refused?.error === null ? (
          <div autofocus tabIndex={-1}>
            <Callout tone="error">{MEMBERSHIP_UNKNOWN}</Callout>
          </div>
        ) : null}
        <DialogText mix={groupEmailStyle}>{removalText(groupEmail)}</DialogText>
        <FieldGroup autofocus={error !== undefined || undefined} error={error} tabIndex={-1}>
          <FieldGroupLegend>Koho</FieldGroupLegend>
          <div mix={choicesStyle}>
            {offered.map(({ id, name }) => (
              <Check defaultChecked={isChosen(id)} isRow key={id} name={SOLVER_FIELD} value={id}>
                {name}
              </Check>
            ))}
          </div>
        </FieldGroup>
      </TaskDialog>
    )
  }
}
