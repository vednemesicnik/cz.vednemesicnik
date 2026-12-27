import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { taskState, type TaskTimes } from './task-state.ts'

const AT = '2026-12-01T09:00:00.000Z'
const NOTHING: TaskTimes = { cancelledAt: null, doneAt: null, readyAt: null, startedAt: null }

describe('taskState', () => {
  it('follows the furthest step the task has reached', () => {
    let ready = { ...NOTHING, readyAt: AT }
    let started = { ...ready, startedAt: AT }

    assert.equal(taskState(NOTHING), 'backlog')
    assert.equal(taskState(ready), 'ready')
    assert.equal(taskState(started), 'started')
    assert.equal(taskState({ ...started, doneAt: AT }), 'done')
  })

  it('is cancelled whatever the task had reached before', () => {
    assert.equal(taskState({ ...NOTHING, cancelledAt: AT }), 'cancelled')
    assert.equal(
      taskState({ cancelledAt: AT, doneAt: null, readyAt: AT, startedAt: AT }),
      'cancelled',
    )
  })
})
