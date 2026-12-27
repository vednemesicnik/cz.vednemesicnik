import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { TaskEventDetails } from '../../domain/task-event.ts'
import { eventText } from './task-history.tsx'

/** What the history says of an edit of 1 December 2026. */
function textOfEdit(edit: Partial<TaskEventDetails['edited']>): string {
  return eventText({
    at: Temporal.Instant.from('2026-12-01T08:40:00Z'),
    by: 'Jana Nováková',
    detail: { changed: ['deadline'], previous: {}, ...edit },
    id: 'x',
    kind: 'edited',
    lostBy: [],
  })
}

describe('what the history says of an edit', () => {
  it('names the fields that changed, one after another', () => {
    let deadline = { from: null, to: '2026-12-31' }
    assert.equal(
      textOfEdit({ changed: ['title', 'description', 'links', 'deadline'], deadline }),
      'Upraveno: název, popis, odkazy, termín nově 31. 12.',
    )
  })

  it('says the deadline before and after, with the year where it is another', () => {
    assert.equal(
      textOfEdit({ deadline: { from: '2026-12-15', to: '2026-12-31' } }),
      'Upraveno: termín 15. 12. → 31. 12.',
    )
    assert.equal(
      textOfEdit({ deadline: { from: '2026-12-15', to: '2027-01-10' } }),
      'Upraveno: termín 15. 12. → 10. 1. 2027',
    )
    assert.equal(
      textOfEdit({ deadline: { from: '2026-12-15', to: null } }),
      'Upraveno: termín 15. 12. odebrán',
    )
  })
})
