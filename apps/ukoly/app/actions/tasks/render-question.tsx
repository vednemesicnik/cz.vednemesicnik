import type { TaskStore } from '../../data/tasks.server.ts'
import { boardAskedFrom } from '../../domain/board-return.ts'
import { renderBoard } from '../render-board.tsx'
import type { TaskVisit, VisitContext } from './move-steps.tsx'
import { TaskPage } from './task-page.tsx'
import { type TaskQuestion, TaskQuestionDialog } from './task-question.tsx'

/**
 * The question before a move, over the page it was asked from: the task's own or, for _Hotovo_, the
 * one question a card leads to (`11b`), the board with its filter.
 */
export async function renderQuestion(
  context: VisitContext,
  { board, person, task }: TaskVisit,
  tasks: TaskStore,
  question: TaskQuestion,
  status = 200,
): Promise<Response> {
  let asked =
    question.move === 'finish' ? boardAskedFrom(context.url.searchParams, person.id) : null
  if (asked === null) {
    return context.render(
      <TaskPage
        board={board.board}
        boards={board.boards}
        person={person}
        question={question}
        standing={board.standing}
        task={task}
      />,
      { status },
    )
  }
  return renderBoard(context, tasks, {
    asked,
    dialog: (
      <TaskQuestionDialog
        boardFilter={asked}
        boardKey={board.board.key}
        groupEmail={board.board.groupEmail}
        personId={person.id}
        question={question}
        task={task}
      />
    ),
    person,
    status,
    visit: board,
  })
}
