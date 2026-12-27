import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CountedTextarea } from '@vednemesicnik/ui/public/counted-textarea/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'

import type { DropPlace } from '../../data/task-moves.server.ts'
import type { Task } from '../../data/tasks.server.ts'
import { OUTCOME_MAX_LENGTH } from '../../domain/outcome-text.ts'
import { type StepOrigin, stepSearch } from '../../domain/step-return.ts'
import { routes } from '../../routes.ts'
import { DELETION_HINT, DELETION_TEXT } from './deletion-words.ts'
import {
  BACKLOG_TEXT,
  cancelText,
  REASON_HINT,
  REASON_TOO_LONG,
  RESULT_HINT,
  RESULT_TOO_LONG,
  solverNames,
} from './move-words.ts'
import { originHref } from './origin-href.ts'
import { OUTCOME_FIELD, SEEN_FIELD, TO_FIELD } from './public/task-form-fields.ts'
import { type RefusedRemoval, RemoveSolversDialog } from './remove-solvers-dialog.tsx'
import { TaskDialog } from './task-dialog.tsx'

/** What the page asks about the task, a move or its deletion, and what was written, when it was refused. */
export type TaskQuestion =
  | {
      /** The text of the refused form, which is too long. */
      refused?: { text: string; version: number }
      move: 'cancel' | 'finish'
    }
  | {
      move: 'backlog'
      /** Where the card was dropped, which the answer still puts it to (`12b`). */
      place?: DropPlace
    }
  | { move: 'remove-solvers'; refused?: RefusedRemoval }
  | { move: 'delete'; refused?: { error: string; text: string; version: number } }

export type TaskQuestionDialogProps = {
  boardKey: string
  /** The board's Google group, which somebody taken off has to have left. */
  groupEmail: string
  /** The list the dialog stands over, which _Hotovo_ or a dragged card there leads to. */
  origin?: StepOrigin
  personId: string
  question: TaskQuestion
  task: Task
}

const namesStyle = css({ overflowWrap: 'anywhere' })

/** Who the move takes the task from, on a line of its own (`14b`, `14e`). */
function SolversLine(handle: Handle<{ names: string }>) {
  return () => (
    <DialogText mix={namesStyle}>
      {'Teď řeší: '}
      <b>{handle.props.names}</b>
    </DialogText>
  )
}

/**
 * The dialog over the task's page or a list: _Hotovo_ (`14a`), _Zrušit úkol_ (`14b`), taking solvers off
 * (`14c`), the backlog (`14e`), and _Smazat úkol_ (`14d`).
 */
export function TaskQuestionDialog(handle: Handle<TaskQuestionDialogProps>) {
  return () => {
    let { boardKey, groupEmail, origin, personId, question, task } = handle.props
    if (question.move === 'remove-solvers') {
      return (
        <RemoveSolversDialog
          boardKey={boardKey}
          groupEmail={groupEmail}
          personId={personId}
          refused={question.refused}
          task={task}
        />
      )
    }

    let { move } = question
    let refused = question.move === 'backlog' ? undefined : question.refused
    let address = { key: boardKey, number: String(task.number) }
    let names = solverNames(task, personId)
    let search = origin === undefined ? '' : stepSearch(origin, personId)
    let dialog = {
      backHref:
        origin === undefined
          ? routes.tasks.show.href(address)
          : originHref(origin, boardKey, personId),
      isBodyFocused: refused !== undefined,
      isOverList: origin !== undefined,
      version: refused?.version ?? task.version,
    }
    let field = {
      autofocus: refused !== undefined,
      defaultValue: refused?.text ?? '',
      id: `task-${OUTCOME_FIELD}`,
      isOptional: true,
      limit: OUTCOME_MAX_LENGTH,
      name: OUTCOME_FIELD,
    }

    switch (move) {
      case 'finish':
        return (
          <TaskDialog
            {...dialog}
            action={routes.tasks.finish.href(address) + search}
            submitLabel="Hotovo"
            title={`Hotovo: ${task.title}`}
          >
            <CountedTextarea
              {...field}
              error={refused === undefined ? undefined : RESULT_TOO_LONG}
              hint={RESULT_HINT}
              label="Výsledek"
              rows={5}
            />
          </TaskDialog>
        )
      case 'cancel':
        return (
          <TaskDialog
            {...dialog}
            action={routes.tasks.cancel.href(address)}
            submitLabel="Zrušit úkol"
            title={`Zrušit úkol „${task.title}“?`}
          >
            <DialogText>{cancelText(names !== '')}</DialogText>
            {names === '' ? null : <SolversLine names={names} />}
            <CountedTextarea
              {...field}
              error={refused === undefined ? undefined : REASON_TOO_LONG}
              hint={REASON_HINT}
              label="Důvod"
              rows={3}
            />
          </TaskDialog>
        )
      case 'delete':
        return (
          <TaskDialog
            {...dialog}
            action={routes.tasks.delete.href(address)}
            isDestructive
            noValidate
            submitLabel="Smazat úkol"
            title={`Smazat úkol „${task.title}“?`}
          >
            <DialogText>{DELETION_TEXT}</DialogText>
            <RequiredLegend isOneField />
            <Field
              error={question.move === 'delete' ? question.refused?.error : undefined}
              hint={DELETION_HINT}
              id={field.id}
              isRequired
            >
              <FieldLabel>Důvod</FieldLabel>
              <FieldTextarea
                autofocus={field.autofocus ? true : undefined}
                defaultValue={field.defaultValue}
                name={field.name}
                rows={3}
              />
            </Field>
          </TaskDialog>
        )
      case 'backlog':
        return (
          <TaskDialog
            {...dialog}
            action={routes.tasks.backlog.href(address) + search}
            submitLabel="Vrátit do zásobníku"
            title={`Vrátit úkol „${task.title}“ do zásobníku?`}
          >
            {question.move === 'backlog' && question.place !== undefined ? (
              <>
                <input name={TO_FIELD} type="hidden" value={String(question.place.to)} />
                <input name={SEEN_FIELD} type="hidden" value={question.place.seen.join(',')} />
              </>
            ) : null}
            <DialogText>{BACKLOG_TEXT}</DialogText>
            <SolversLine names={names} />
          </TaskDialog>
        )
    }
  }
}
