import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { inMyOrder, type MyTask } from './my-tasks.ts'

type Ordered = Pick<MyTask, 'dueOn' | 'state' | 'takenAt'> & { name: string }

function task(name: string, state: MyTask['state'], takenOn: string, dueOn?: string): Ordered {
  return {
    dueOn: dueOn === undefined ? null : Temporal.PlainDate.from(dueOn),
    name,
    state,
    takenAt: Temporal.Instant.from(`${takenOn}T10:00:00Z`),
  }
}

describe('the order of a person’s tasks (16a)', () => {
  it('is by deadline, then started before to do, then by when they took it on', () => {
    let expected = [
      task('po termínu', 'ready', '2026-12-09', '2026-11-30'),
      task('týž den, rozpracovaný', 'started', '2026-12-08', '2026-12-10'),
      task('týž den, vzatý dřív', 'ready', '2026-12-01', '2026-12-10'),
      task('týž den, vzatý později', 'ready', '2026-12-02', '2026-12-10'),
      task('později', 'started', '2026-11-01', '2027-01-05'),
      task('bez termínu, rozpracovaný dřív', 'started', '2026-12-03'),
      task('bez termínu, rozpracovaný později', 'started', '2026-12-04'),
      task('bez termínu, k řešení', 'ready', '2026-11-01'),
    ]
    let names = inMyOrder(expected.toReversed()).map(({ name }) => name)
    assert.deepEqual(
      names,
      expected.map(({ name }) => name),
    )
  })
})
