import type { Handle } from 'remix/component'
import { type StatusTone, StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'

import type { LISTED_STATES } from '../../../domain/request-state.ts'

/** A state the administrators see: never _Neověřená_. */
export type ListedState = (typeof LISTED_STATES)[number]

const STATUS: Record<ListedState, { label: string; tone: StatusTone }> = {
  /* Nobody is on the move once a request is decided either way. */
  declined: { label: 'Zamítnuto', tone: 'neutral' },
  done: { label: 'Založeno', tone: 'done' },
  /* The administrator is the one on the move. */
  waiting: { label: 'Čeká', tone: 'waiting' },
}

/** A request's state as the design system's `StatusTag` (`20b`, `20c`). */
export function RequestStatus(handle: Handle<{ detail?: string; state: ListedState }>) {
  return () => {
    let { detail, state } = handle.props
    let { label, tone } = STATUS[state]
    return (
      <StatusTag detail={detail} tone={tone}>
        {label}
      </StatusTag>
    )
  }
}
