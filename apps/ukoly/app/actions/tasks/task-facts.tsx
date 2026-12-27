import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Avatar } from '@vednemesicnik/ui/public/avatar/component.tsx'
import { DetailAside } from '@vednemesicnik/ui/public/detail-aside/component.tsx'
import { DetailList } from '@vednemesicnik/ui/public/detail-list/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'

import type { Task } from '../../data/tasks.server.ts'
import { deadlineText, isLate, shortDeadlineText } from '../../domain/deadline.ts'
import { longDate, pragueDay, shortSinceText, sinceText } from '../../domain/time.ts'
import { MoveForm } from './move-form.tsx'
import { NOBODY, NOBODY_ANY_MORE } from './task-words.ts'
import { narrowStyle, wideStyle } from './width-style.ts'

export type TaskFactsProps = {
  /** The moment the page is drawn for: what is late, and what is of today. */
  at: Temporal.Instant
  boardName: string
  /** Where the person lets the task go, or `null` where they cannot. */
  letGoHref: string | null
  /** The `id` of the person the page is for, who is _Vy_ among the solvers. */
  personId: string
  /** Where solvers who have left the group are taken off (`14c`), or `null` where nobody can be. */
  removeHref: string | null
  task: Task
}

/* `.ppl` of `navrh.css`. */
const peopleStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  listStyle: 'none',
  margin: 0,
  padding: 0,
  '& > li': { alignItems: 'center', display: 'flex', fontSize: '14px', gap: '10px' },
})

const personStyle = css({ minWidth: 0, overflowWrap: 'anywhere' })

const sinceStyle = css({ color: 'var(--text-secondary)', display: 'block', fontSize: '12px' })

const nobodyStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  margin: 0,
  textWrap: 'pretty',
})

/* As the design system's `.vdm-taskcard__due--late`: its own word, never colour alone. */
const deadlineStyle = css({
  '&[data-late]': {
    color: 'var(--state-problem-text)',
    fontWeight: 'var(--font-weight-semibold)',
  },
})

/* `.solveracts` of `13-Ukol.dc.html`. */
const solverActionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: '13px',
  gap: '8px 16px',
})

/* A small button is 30 px high, and a finger gets 44 (`13f`). */
const touchStyle = css({
  [PHONE]: {
    position: 'relative',
    '&::after': { content: '""', inset: '-8px', position: 'absolute' },
  },
})

const linkTouchStyle = css({
  [PHONE]: { alignItems: 'center', display: 'inline-flex', minHeight: '44px' },
})

const valueStyle = css({ overflowWrap: 'anywhere' })

/** Whether the task had solvers when it was cancelled, whom its history then names. */
function lostSolvers({ history, state }: Task): boolean {
  if (state !== 'cancelled') return false
  return (history.find(({ kind }) => kind === 'cancelled')?.lostBy.length ?? 0) > 0
}

/**
 * The facts of a task beside its texts (`13a`): who solves it, its deadline, who added it and its
 * number. A task nobody has taken on yet has no list of solvers; a cancelled one says that it has
 * none any more (`13d`).
 */
export function TaskFacts(handle: Handle<TaskFactsProps>) {
  return () => {
    let { at, boardName, letGoHref, personId, removeHref, task } = handle.props
    let today = pragueDay(at)
    let isOverdue = isLate(task.dueOn, task.state, today)
    let late = isOverdue ? ' · po termínu' : ''

    return (
      <DetailAside>
        {task.solvers.length === 0 && task.state !== 'cancelled' ? null : (
          <DetailSection>
            <DetailSectionTitle>Řešitelé</DetailSectionTitle>
            {task.solvers.length === 0 ? (
              <p mix={nobodyStyle}>{lostSolvers(task) ? NOBODY_ANY_MORE : NOBODY}</p>
            ) : (
              <ul mix={peopleStyle}>
                {task.solvers.map(({ id, name, since }) => (
                  <li key={id}>
                    <Avatar name={name} size={32} />
                    <span mix={personStyle}>
                      {id === personId ? 'Vy' : name}
                      <span mix={sinceStyle}>
                        <span mix={wideStyle}>{sinceText(since, at)}</span>
                        <span mix={narrowStyle}>{shortSinceText(since, at)}</span>
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {letGoHref === null && removeHref === null ? null : (
              <div mix={solverActionsStyle}>
                {letGoHref === null ? null : (
                  <MoveForm action={letGoHref} mix={touchStyle} size="sm" variant="outline">
                    Pustím to
                  </MoveForm>
                )}
                {removeHref === null ? null : (
                  <Link href={removeHref} mix={linkTouchStyle}>
                    Řešitel už ve skupině není?
                  </Link>
                )}
              </div>
            )}
          </DetailSection>
        )}
        <DetailList hasShortTerms>
          {task.dueOn === null ? null : (
            <>
              <dt>Termín</dt>
              <dd data-late={isOverdue ? '' : undefined} mix={deadlineStyle}>
                <span mix={wideStyle}>{deadlineText(task.dueOn) + late}</span>
                <span mix={narrowStyle}>{shortDeadlineText(task.dueOn, today) + late}</span>
              </dd>
            </>
          )}
          <dt>Přidáno</dt>
          <dd mix={valueStyle}>{`${task.addedBy}, ${longDate(pragueDay(task.addedAt))}`}</dd>
          <dt>Číslo</dt>
          <dd mix={valueStyle}>{`${boardName} #${task.number}`}</dd>
        </DetailList>
      </DetailAside>
    )
  }
}
