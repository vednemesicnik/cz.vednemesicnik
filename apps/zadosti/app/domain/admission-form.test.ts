import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { DECIDED_ON_FIELD, readAdmissionForm } from './admission-form.ts'

const DAYS = {
  first: Temporal.PlainDate.from('2026-11-02'),
  last: Temporal.PlainDate.from('2026-12-25'),
}

function read(typed: string) {
  let form = new FormData()
  form.set(DECIDED_ON_FIELD, typed)
  return readAdmissionForm(form, DAYS)
}

describe('the day of the assembly’s decision', () => {
  it('takes the day of sending, today and what is between', () => {
    for (let day of ['2026-11-02', '2026-12-12', '2026-12-25']) {
      let reading = read(day)
      assert.equal(reading.ok && reading.decidedOn.toString(), day)
    }
  })

  it('refuses a day before the application was sent and one that has not come', () => {
    assert.equal(read('2026-11-01').form.errors.decidedOn, 'early')
    assert.equal(read('2026-12-26').form.errors.decidedOn, 'late')
  })

  it('refuses what is no day, and keeps what was sent', () => {
    for (let typed of ['', '2026-02-30', '12. 12. 2026']) {
      assert.equal(read(typed).form.errors.decidedOn, 'missing')
      assert.equal(read(typed).form.values.decidedOn, typed)
    }
  })
})
