import { stepOrigin } from '../../domain/step-return.ts'
import { renderBoard } from '../render-board.tsx'
import { renderMyTasks } from '../render-my-tasks.tsx'
import type { TaskActionDependencies } from './controller.ts'
import type { TaskVisit, VisitContext } from './move-steps.tsx'
import { TaskPage } from './task-page.tsx'
import { type TaskQuestion, TaskQuestionDialog } from './task-question.tsx'

/**
 * The question before a move, over the page it was asked from: the task's own or, for the two
 * questions a list leads to, the board with its filter (`11b`, `12b`) or _Moje úkoly_ (`16a`).
 */
export async function renderQuestion(
  context: VisitContext,
  { board, person, task }: TaskVisit,
  { domain, tasks }: TaskActionDependencies,
  question: TaskQuestion,
  status = 200,
): Promise<Response> {
  let isFromList = question.move === 'finish' || question.move === 'backlog'
  let origin = isFromList ? stepOrigin(context.url.searchParams, person.id) : null
  if (origin === null) {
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
  let dialog = (
    <TaskQuestionDialog
      boardKey={board.board.key}
      groupEmail={board.board.groupEmail}
      origin={origin}
      personId={person.id}
      question={question}
      task={task}
    />
  )
  if (origin.list === 'my') {
    let { boards, isUnsettled } = board
    return renderMyTasks(context, { boards, dialog, domain, isUnsettled, person, status })
  }
  return renderBoard(context, tasks, {
    asked: origin.filter,
    dialog,
    person,
    status,
    visit: board,
  })
}
