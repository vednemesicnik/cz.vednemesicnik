import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  activityFailedCallout,
  type ActivityRun,
  activityRunEvent,
  readActivityRun,
  writeActivityRun,
} from './activity-check.ts'
import { fromPlainDate } from './time.ts'

const NOTHING: ActivityRun = {
  drops: 0,
  questions: 0,
  refused: 0,
  reminders: 0,
  unconfirmed: 0,
  warnings: 0,
}
const plain = (text: string) => text.replaceAll('\u00a0', ' ').replaceAll('\u2060', '')

describe('a run of the activity question', () => {
  it('counts only what it did, and says so when that was nothing', () => {
    assert.equal(plain(activityRunEvent(NOTHING)), 'Nebylo co posílat ani koho vyřadit.')
    assert.equal(
      plain(activityRunEvent({ ...NOTHING, drops: 1, reminders: 2, unconfirmed: 3 })),
      'Připomínky: 2 · vyřazení: 1 · e-maily bez potvrzeného odeslání: 3.',
    )
  })

  it('is read back as it was written, and not at all from anything else', () => {
    let run = { ...NOTHING, questions: 4, warnings: 1 }
    assert.deepEqual(readActivityRun(writeActivityRun(run)), run)
    for (let text of [null, 'null', '{']) assert.equal(readActivityRun(text), null)
  })

  it('tells e-mails without a confirmation from a run that never ended', () => {
    let unconfirmed = activityFailedCallout({ ...NOTHING, unconfirmed: 1 })
    let interrupted = activityFailedCallout(null)
    assert.match(plain(unconfirmed.title ?? ''), /chybí potvrzení o odeslání/)
    assert.match(interrupted.title ?? '', /nedokončila/)
  })
})

describe('the day a question went', () => {
  it('takes z or ze by how it is read', () => {
    let day = (value: string) => plain(fromPlainDate(Temporal.PlainDate.from(value)))
    assert.equal(day('2027-09-01'), 'z 1. 9. 2027')
    assert.equal(day('2027-09-02'), 'ze 2. 9. 2027')
  })
})
