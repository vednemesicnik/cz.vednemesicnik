import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { today } from '../../../domain/dates.ts'
import { readActDate } from './act-date.ts'

const FIELD = { label: 'Datum platby', name: 'paidOn' }

function read(written?: string) {
  let formData = new FormData()
  if (written !== undefined) formData.set(FIELD.name, written)
  let read = readActDate(formData, FIELD)
  return 'field' in read ? { ...read, message: read.message.replaceAll('\u00a0', ' ') } : read
}

describe('the day of an act', () => {
  it('is today or any day before', () => {
    for (let on of [today(), today().subtract({ years: 1 })]) {
      assert.deepEqual(read(on.toString()), { on })
    }
  })

  it('is refused at its field when it is missing, unreadable or still to come', () => {
    let missing = { field: 'paidOn', message: 'Vyplňte datum platby.' }
    assert.deepEqual(read(), missing)
    assert.deepEqual(read(''), missing)
    assert.deepEqual(read('2026-02-30'), missing)
    assert.deepEqual(read(today().add({ days: 1 }).toString()), {
      field: 'paidOn',
      message: 'Zadejte dnešní nebo dřívější datum platby.',
    })
  })
})
