import type { Handle, RemixNode } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'

import type { Task } from '../../data/tasks.server.ts'
import { clockTime, historyTime, now, pragueDay } from '../../domain/time.ts'
import { eventText } from './task-history.tsx'

export type ChangedMeanwhileProps = {
  /** What became of the person's change, and what the page shows. */
  outcome: string
  task: Task
  /** What they wrote, for them to copy (`CalloutReturned`); a move often has nothing. */
  unsaved?: RemixNode
}

/** `14:10`, or with its day where that is not today. */
function eventTime(at: Temporal.Instant): string {
  return pragueDay(at).equals(pragueDay(now())) ? clockTime(at) : historyTime(at)
}

/**
 * Why a change was refused: somebody changed the task first (`13g`, `15c`). It says the last event
 * of the task's history, and the focus starts on it.
 */
export function ChangedMeanwhile(handle: Handle<ChangedMeanwhileProps>) {
  return () => {
    let { outcome, task, unsaved } = handle.props
    let last = task.history[0]
    return (
      <div autofocus tabIndex={-1}>
        <Callout tone="warning">
          <CalloutTitle>Úkol se mezitím změnil</CalloutTitle>
          {last === undefined ? null : (
            <>
              {`${eventTime(last.at)} · ${eventText(last)} · ${last.by}`}
              <br />
            </>
          )}
          {outcome}
          {unsaved}
        </Callout>
      </div>
    )
  }
}
