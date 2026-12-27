import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CountedTextarea } from '@vednemesicnik/ui/public/counted-textarea/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'

import type { Task } from '../../data/tasks.server.ts'
import { fromBoardSearch } from '../../domain/board-return.ts'
import { OUTCOME_MAX_LENGTH } from '../../domain/outcome-text.ts'
import { type SolverFilter, solverSearch } from '../../domain/solver-filter.ts'
import { routes } from '../../routes.ts'
import {
  BACKLOG_TEXT,
  cancelText,
  REASON_HINT,
  REASON_TOO_LONG,
  RESULT_HINT,
  RESULT_TOO_LONG,
  solverNames,
} from './move-words.ts'
import { OUTCOME_FIELD } from './public/task-form-fields.ts'
import { type RefusedRemoval, RemoveSolversDialog } from './remove-solvers-dialog.tsx'
import { TaskDialog } from './task-dialog.tsx'

/** Which move of the task the page asks about, and what was written, when it was refused. */
export type TaskQuestion =
  | {
      /** The text of the refused form, which is too long. */
      refused?: { text: string; version: number }
      move: 'backlog' | 'cancel' | 'finish'
    }
  | { move: 'remove-solvers'; refused?: RefusedRemoval }

export type TaskQuestionDialogProps = {
  /** The filter of the board the dialog stands over, which _Hotovo_ on a card leads to. */
  boardFilter?: SolverFilter
  boardKey: string
  /** The board's Google group, which somebody taken off has to have left. */
  groupEmail: string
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
 * The dialog over the task's page or its board: _Hotovo_ (`14a`), _Zrušit úkol_ (`14b`), taking solvers off
 * (`14c`), the backlog (`14e`).
 */
export function TaskQuestionDialog(handle: Handle<TaskQuestionDialogProps>) {
  return () => {
    let { boardFilter, boardKey, groupEmail, personId, question, task } = handle.props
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

    let { move, refused } = question
    let address = { key: boardKey, number: String(task.number) }
    let names = solverNames(task, personId)
    let dialog = {
      backHref:
        boardFilter === undefined
          ? routes.tasks.show.href(address)
          : routes.board.href({ key: boardKey }) + solverSearch(boardFilter, personId),
      isBodyFocused: refused !== undefined,
      isOverBoard: boardFilter !== undefined,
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
            action={
              routes.tasks.finish.href(address) +
              (boardFilter === undefined ? '' : fromBoardSearch(boardFilter, personId))
            }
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
      case 'backlog':
        return (
          <TaskDialog
            {...dialog}
            action={routes.tasks.backlog.href(address)}
            submitLabel="Vrátit do zásobníku"
            title={`Vrátit úkol „${task.title}“ do zásobníku?`}
          >
            <DialogText>{BACKLOG_TEXT}</DialogText>
            <SolversLine names={names} />
          </TaskDialog>
        )
    }
  }
}
