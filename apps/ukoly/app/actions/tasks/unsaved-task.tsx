import type { Handle } from 'remix/component'
import { formatPlainDate } from '@vednemesicnik/server-kit/prague-time.ts'
import { CalloutReturned } from '@vednemesicnik/ui/public/callout-returned/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { isDay, type TaskInput } from '../../domain/public/task-form.ts'

/** Names what the edit's form held. */
const UNSAVED_TASK = 'Vaše neuložené znění'

/** `Termín: 31. 12. 2026`; what is no date stands as it was sent. */
function deadlineLine(dueOn: string): string {
  if (dueOn === '') return 'Bez termínu'
  return tied`Termín: ${isDay(dueOn) ? formatPlainDate(Temporal.PlainDate.from(dueOn)) : dueOn}`
}

/** What a person wrote into a task's form and the app did not save (`15c`). */
export function UnsavedTask(handle: Handle<{ values: TaskInput }>) {
  return () => {
    let { description, dueOn, links, title } = handle.props.values
    let lines = [
      description.trim(),
      ...links.map(({ label, url }) => [label, url].filter((part) => part !== '').join(': ')),
      deadlineLine(dueOn),
    ].filter((line) => line !== '')

    return (
      <CalloutReturned label={UNSAVED_TASK}>
        {title.trim() === '' ? null : <b>{`${title.trim()}\n`}</b>}
        {lines.join('\n')}
      </CalloutReturned>
    )
  }
}
