import type { Handle } from 'remix/component'
import { StatusTag, type StatusTone } from '@vednemesicnik/ui/public/status-tag/component.tsx'

import type { ListedState } from '../requests/request-status.tsx'

/** An enrolment's states in words: it is about a person, so nobody is _zamítnutý_ (`22a`). */
export const ENROLMENT_STATE_LABELS: Record<ListedState, string> = {
  declined: 'Nepřijato',
  done: 'Přijato',
  waiting: 'Čeká',
}

const TONES: Record<ListedState, StatusTone> = {
  declined: 'neutral',
  done: 'done',
  waiting: 'waiting',
}

/** An enrolment's state as the design system's `StatusTag` (`22b`, `22g`, `22h`). */
export function EnrolmentStatus(handle: Handle<{ detail: string; state: ListedState }>) {
  return () => {
    let { detail, state } = handle.props
    return (
      <StatusTag detail={detail} tone={TONES[state]}>
        {ENROLMENT_STATE_LABELS[state]}
      </StatusTag>
    )
  }
}
