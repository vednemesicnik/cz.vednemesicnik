import { describe, it } from 'remix/test'
import { Session, createSession } from 'remix/session'

import * as assert from './assert.ts'
import { takeToast } from './page-toast.server.ts'
import { newRowId } from './row-id.server.ts'
import {
  formText,
  idParam,
  ROLE_LOST_MESSAGE,
  roleLost,
  rowIdParam,
} from './settings-change.server.ts'

function contextOf(form: FormData = new FormData()) {
  let session = createSession()
  let entries = new Map<unknown, unknown>([
    [FormData, form],
    [Session, session],
  ])
  return { get: (key: unknown) => entries.get(key) }
}

describe('formText', () => {
  it('reads a text field, and nothing for a missing one or a file', () => {
    let form = new FormData()
    form.set('name', 'Spolek')
    form.set('file', new File(['x'], 'x.txt'))
    let context = contextOf(form)
    assert.equal(formText(context, 'name'), 'Spolek')
    assert.equal(formText(context, 'missing'), '')
    assert.equal(formText(context, 'file'), '')
  })
})

describe('idParam', () => {
  it('takes a positive whole number and nothing else', () => {
    assert.equal(idParam('12'), 12)
    for (let value of [undefined, '', '0', '012', '-1', '1.5', 'abc', '1'.repeat(17)]) {
      assert.equal(idParam(value), null)
    }
  })
})

describe('rowIdParam', () => {
  it('takes a row ID and nothing else, a counted one included', () => {
    let id = newRowId()
    assert.equal(rowIdParam(id), id)
    for (let value of [undefined, '', '1', '12', `${id}a`, id.toUpperCase()]) {
      assert.equal(rowIdParam(value), null)
    }
  })
})

describe('roleLost', () => {
  it('sends the sender home with the error toast', () => {
    let context = contextOf()
    let response = roleLost(context, '/')
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), '/')
    let session = context.get(Session) as Session
    let next = { get: () => createSession(session.id, session.data) }
    assert.deepEqual(takeToast(next), { message: ROLE_LOST_MESSAGE, tone: 'error' })
  })
})
