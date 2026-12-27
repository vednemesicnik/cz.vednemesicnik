import { describe, it } from 'remix/test'
import { createSession, Session } from 'remix/session'

import * as assert from '../assert.ts'
import { takeToast } from '../page-toast.server.ts'
import { newRowId } from '../row-id.server.ts'
import { ROLE_LOST_MESSAGE } from '../settings-change.server.ts'
import {
  administratorAddedMessage,
  duplicateMessage,
  INVALID_ADDRESS_MESSAGE,
  OFF_DOMAIN_MESSAGE,
} from './access-address.ts'
import {
  addAdministrator,
  askedAdministrator,
  removeAdministrator,
} from './administrator-steps.server.ts'
import type { Administrator, AdministratorChange } from './administrators.server.ts'

const AT = Temporal.Instant.from('2026-12-17T10:00:00Z')
const MARIE = 'marie.horakova@vednemesicnik.test'
const TOMAS = 'tomas.dvorak@vednemesicnik.test'
const WAYS = { home: '/', settings: '/settings' }

function contextOf(form: Record<string, string> = {}) {
  let formData = new FormData()
  for (let [name, value] of Object.entries(form)) formData.set(name, value)
  let entries = new Map<unknown, unknown>([
    [FormData, formData],
    [Session, createSession()],
  ])
  return { get: (key: unknown) => entries.get(key) }
}

/** The toast the page after the redirect shows. */
function nextToast(context: ReturnType<typeof contextOf>) {
  let session = context.get(Session) as Session
  return takeToast({ get: () => createSession(session.id, session.data) })
}

function administratorOf(email: string): Administrator {
  return {
    addedAt: AT,
    addedBy: null,
    addedByName: null,
    displayName: null,
    email,
    id: newRowId(),
  }
}

function assertLeadsTo(answer: unknown, path: string): void {
  assert.ok(answer instanceof Response)
  assert.equal(answer.status, 303)
  assert.equal(answer.headers.get('location'), path)
}

describe('addAdministrator', () => {
  /** Sends the address to a store that answers so, and says what the store was asked. */
  async function add(value: string, result: AdministratorChange = { ok: true }) {
    let context = contextOf({ email: value })
    let asked: unknown[][] = []
    let answer = await addAdministrator(context, {
      ...WAYS,
      administrators: {
        add: async (...sent) => {
          asked.push(sent)
          return result
        },
      },
      at: AT,
      by: MARIE,
      domain: 'vednemesicnik.test',
    })
    return { answer, asked, toast: nextToast(context) }
  }

  it('adds the normalised address and says so in Settings', async () => {
    let { answer, asked, toast } = await add(' Tomas.Dvorak@vednemesicnik.test ')
    assertLeadsTo(answer, '/settings')
    assert.deepEqual(asked, [[MARIE, TOMAS, AT]])
    assert.equal(toast?.message, administratorAddedMessage(TOMAS))
    assert.equal(toast?.tone, 'neutral')
  })

  it('gives back an address it cannot take, before the store is asked', async () => {
    for (let [value, error] of [
      ['tomas', INVALID_ADDRESS_MESSAGE],
      ['tomas.dvorak@external.test', OFF_DOMAIN_MESSAGE],
    ] as const) {
      let { answer, asked, toast } = await add(value)
      assert.deepEqual(answer, { error, value })
      assert.deepEqual(asked, [])
      assert.equal(toast, undefined)
    }
  })

  it('gives back an address already listed', async () => {
    let { answer } = await add(TOMAS, { ok: false, reason: 'duplicate' })
    assert.deepEqual(answer, { error: duplicateMessage('account', TOMAS), value: TOMAS })
  })

  it('sends a sender who no longer administers home', async () => {
    let { answer, toast } = await add(TOMAS, { ok: false, reason: 'not-admin' })
    assertLeadsTo(answer, '/')
    assert.equal(toast?.message, ROLE_LOST_MESSAGE)
  })
})

describe('askedAdministrator', () => {
  it('finds one whose row offers a removal, and nobody else', async () => {
    let marie = administratorOf(MARIE)
    let tomas = administratorOf(TOMAS)
    let ask = (listed: Administrator[], id: string | undefined) =>
      askedAdministrator({ administrators: { list: async () => listed }, id, self: MARIE })

    assert.equal(await ask([marie, tomas], tomas.id), tomas)
    assert.equal(await ask([marie, tomas], marie.id), null)
    assert.equal(await ask([tomas], tomas.id), null)
    assert.equal(await ask([marie, tomas], newRowId()), null)
    assert.equal(await ask([marie, tomas], undefined), null)
  })
})

describe('removeAdministrator', () => {
  async function remove(id: string | undefined, result: AdministratorChange = { ok: true }) {
    let context = contextOf()
    let asked: unknown[][] = []
    let answer = await removeAdministrator(context, {
      ...WAYS,
      administrators: {
        remove: async (...sent) => {
          asked.push(sent)
          return result
        },
      },
      by: MARIE,
      id,
    })
    return { answer, asked, toast: nextToast(context) }
  }

  it('removes them and leads back to Settings, whatever else the store refuses', async () => {
    let id = newRowId()
    for (let result of [
      { ok: true },
      { ok: false, reason: 'self' },
      { ok: false, reason: 'last-admin' },
      { ok: false, reason: 'not-found' },
    ] as const) {
      let { answer, asked, toast } = await remove(id, result)
      assertLeadsTo(answer, '/settings')
      assert.deepEqual(asked, [[MARIE, id]])
      assert.equal(toast, undefined)
    }
  })

  it('leads back from an address that names no row, without asking the store', async () => {
    let { answer, asked } = await remove('1')
    assertLeadsTo(answer, '/settings')
    assert.deepEqual(asked, [])
  })

  it('sends a sender who no longer administers home', async () => {
    let { answer, toast } = await remove(newRowId(), { ok: false, reason: 'not-admin' })
    assertLeadsTo(answer, '/')
    assert.equal(toast?.message, ROLE_LOST_MESSAGE)
  })
})
