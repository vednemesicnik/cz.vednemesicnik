import type { Handle, RemixNode } from 'remix/component'
import { History } from '@vednemesicnik/ui/public/history/component.tsx'
import { HistoryItem } from '@vednemesicnik/ui/public/history-item/component.tsx'

import type { TaskEvent } from '../../data/task-events.server.ts'
import type { EditedField, TaskEventDetails } from '../../domain/task-event.ts'
import { historyTime, pragueDay, shortDate } from '../../domain/time.ts'

/** What an edit changed, as the history names it; the deadline has words of its own. */
const FIELD_NAMES: Record<Exclude<EditedField, 'deadline'>, string> = {
  description: 'popis',
  links: 'odkazy',
  title: 'název',
}

/** `termín 15. 12. → 31. 12.`, the years only where they differ from the event's own. */
function deadlineChange(
  { from, to }: NonNullable<TaskEventDetails['edited']['deadline']>,
  at: Temporal.Instant,
): string {
  let day = (value: string) => shortDate(Temporal.PlainDate.from(value), pragueDay(at))
  if (from === null) return to === null ? 'termín' : `termín nově ${day(to)}`
  return to === null ? `termín ${day(from)} odebrán` : `termín ${day(from)} → ${day(to)}`
}

/** `Upraveno: název, popis`. */
function editedText({ changed, deadline }: TaskEventDetails['edited'], at: Temporal.Instant) {
  let parts = changed.map((field) => {
    if (field !== 'deadline') return FIELD_NAMES[field]
    return deadline === undefined ? 'termín' : deadlineChange(deadline, at)
  })
  return `Upraveno: ${parts.join(', ')}`
}

/** What happened, the verb first (`13a`, `13d`). */
export function eventText(event: TaskEvent): string {
  switch (event.kind) {
    case 'backlogged':
      return 'Vráceno do zásobníku'
    case 'cancelled':
      return 'Zrušeno'
    case 'created':
      return event.detail.isReady ? 'Přidáno rovnou do sloupce K řešení' : 'Přidáno do zásobníku'
    case 'done':
      return 'Dokončeno'
    case 'edited':
      return editedText(event.detail, event.at)
    case 'let_go':
      return 'Úkol puštěn'
    case 'readied':
      return 'Přesunuto do sloupce K řešení'
    case 'removed':
      return event.lostBy.length > 1 ? 'Odebrání řešitelů' : 'Odebrání řešitele'
    case 'reopened':
      return 'Znovu otevřeno'
    case 'restored':
      return 'Obnoveno'
    case 'started':
      return 'Začato'
    case 'stopped':
      return 'Práce přerušena'
    case 'taken':
      return 'Vzato k řešení'
  }
}

/** Whom the event took the task from, on its second line. */
function lostByText({ kind, lostBy }: TaskEvent): string | undefined {
  if (lostBy.length === 0) return undefined
  let names = lostBy.join(', ')
  if (kind === 'removed') {
    return `${lostBy.length === 1 ? 'Řešitel' : 'Řešitelé'} mimo skupinu: ${names}`
  }
  return `${lostBy.length === 1 ? 'Dosavadní řešitel' : 'Dosavadní řešitelé'}: ${names}`
}

/** The words the event took away or brought, closed under what they are. */
function moreOf(event: TaskEvent): { summary: string; text: RemixNode } | undefined {
  if (event.kind === 'done' && event.detail.result !== null) {
    return { summary: 'Výsledek', text: event.detail.result }
  }
  if (event.kind === 'cancelled' && event.detail.reason !== null) {
    return { summary: 'Důvod zrušení', text: event.detail.reason }
  }
  if (event.kind !== 'edited') return undefined
  let { description = null, title } = event.detail.previous
  if (title === undefined && description === null) return undefined
  return {
    summary: 'Předchozí znění',
    text: (
      <>
        {title === undefined ? null : <b>{title}</b>}
        {title === undefined || description === null ? null : '\n'}
        {description}
      </>
    ),
  }
}

/** The history of a task (`13a`), the newest first. */
export function TaskHistory(handle: Handle<{ events: readonly TaskEvent[] }>) {
  return () => (
    <History>
      {handle.props.events.map((event) => (
        <HistoryItem
          detail={lostByText(event)}
          key={event.id}
          more={moreOf(event)}
          time={historyTime(event.at)}
          who={event.by}
        >
          {eventText(event)}
        </HistoryItem>
      ))}
    </History>
  )
}
