import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { now } from '../domain/time.ts'
import { createTestApp, seedAdmin } from '../test-app.server.ts'
import { testRowId } from '../test-row-id.ts'
import { sessions } from './schema.generated.ts'

describe('access directory', () => {
  it('seeds the first administrator only while there is no named account', async () => {
    let app = await createTestApp()
    try {
      assert.equal(await app.directory.seedInitialAdmin('marie@vednemesicnik.test', now()), true)
      assert.equal(await app.directory.seedInitialAdmin('jakub@vednemesicnik.test', now()), false)

      let accounts = await app.directory.listAccounts()
      assert.deepEqual(
        accounts.map((account) => [account.email, account.isAdmin]),
        [['marie@vednemesicnik.test', true]],
      )
    } finally {
      await app.close()
    }
  })

  it('lets only an administrator change the list, and refuses a duplicate', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')

      assert.deepEqual(
        await app.directory.addAccount('marie@vednemesicnik.test', 'eva@vednemesicnik.test', now()),
        { ok: true },
      )
      assert.deepEqual(
        await app.directory.addAccount('marie@vednemesicnik.test', 'eva@vednemesicnik.test', now()),
        {
          ok: false,
          reason: 'duplicate',
        },
      )
      assert.deepEqual(
        await app.directory.addAccount('eva@vednemesicnik.test', 'jan@vednemesicnik.test', now()),
        {
          ok: false,
          reason: 'not-admin',
        },
      )
      assert.deepEqual(
        await app.directory.addGroup(
          'eva@vednemesicnik.test',
          'vybor@vednemesicnik.test',
          null,
          now(),
        ),
        {
          ok: false,
          reason: 'not-admin',
        },
      )
    } finally {
      await app.close()
    }
  })

  it('keeps the last administrator and never lets anybody act on themselves', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')
      await app.directory.addAccount('marie@vednemesicnik.test', 'jakub@vednemesicnik.test', now())
      await app.people.recordSignIn('jakub@vednemesicnik.test', 'Jakub Novák', now())
      let [marie, jakub] = await app.directory.listAccounts()
      assert.ok(marie !== undefined && jakub !== undefined)

      assert.deepEqual(
        await app.directory.removeAccount('marie@vednemesicnik.test', marie.id, now()),
        {
          ok: false,
          reason: 'self',
        },
      )
      assert.deepEqual(
        await app.directory.setAdmin('marie@vednemesicnik.test', marie.id, false, now()),
        {
          ok: false,
          reason: 'self',
        },
      )

      assert.deepEqual(
        await app.directory.setAdmin('marie@vednemesicnik.test', jakub.id, true, now()),
        {
          ok: true,
        },
      )
      // Jakub, now an administrator, takes Marie's role; Marie is then the one who is not.
      assert.deepEqual(
        await app.directory.setAdmin('jakub@vednemesicnik.test', marie.id, false, now()),
        {
          ok: true,
        },
      )
      assert.deepEqual(
        await app.directory.setAdmin('marie@vednemesicnik.test', jakub.id, false, now()),
        {
          ok: false,
          reason: 'not-admin',
        },
      )
      assert.deepEqual(
        await app.directory.removeAccount('jakub@vednemesicnik.test', testRowId(999), now()),
        {
          ok: false,
          reason: 'not-found',
        },
      )
    } finally {
      await app.close()
    }
  })

  it('ends every session of a removed account in the same transaction', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')
      await app.directory.addAccount('marie@vednemesicnik.test', 'eva@vednemesicnik.test', now())
      await app.browser().signInAs('eva@vednemesicnik.test')
      await app.browser().signInAs('eva@vednemesicnik.test')
      await app.browser().signInAs('marie@vednemesicnik.test')

      let eva = (await app.directory.listAccounts()).find(
        (account) => account.email === 'eva@vednemesicnik.test',
      )
      assert.deepEqual(
        await app.directory.removeAccount(
          'marie@vednemesicnik.test',
          eva?.id ?? testRowId(0),
          now(),
        ),
        {
          ok: true,
        },
      )

      let left = await app.database.findMany(sessions)
      assert.deepEqual(
        left.map((session) => session.email),
        ['marie@vednemesicnik.test'],
      )
    } finally {
      await app.close()
    }
  })

  it('keeps the name of a named account’s last sign-in and ignores a group member', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')
      await app.people.recordSignIn('marie@vednemesicnik.test', 'Marie Nováková', now())
      await app.people.recordSignIn('marie@vednemesicnik.test', 'Marie Horáková', now())
      await app.people.recordSignIn('jan@vednemesicnik.test', 'Jan Novák', now())

      let accounts = await app.directory.listAccounts()
      assert.equal(accounts.length, 1)
      assert.equal(accounts[0]?.displayName, 'Marie Horáková')
    } finally {
      await app.close()
    }
  })

  it('stores a group’s name and keeps it current, never erasing it', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')
      await app.directory.addGroup(
        'marie@vednemesicnik.test',
        'vybor@vednemesicnik.test',
        'Výbor redakce',
        now(),
      )
      await app.directory.addGroup(
        'marie@vednemesicnik.test',
        'sefredakce@vednemesicnik.test',
        null,
        now(),
      )
      let names = async () =>
        (await app.directory.listGroups()).map((group) => [group.email, group.name])

      assert.deepEqual(await names(), [
        ['vybor@vednemesicnik.test', 'Výbor redakce'],
        ['sefredakce@vednemesicnik.test', null],
      ])

      await app.directory.recordGroupName('vybor@vednemesicnik.test', 'Výbor redakce 2026')
      await app.directory.recordGroupName('sefredakce@vednemesicnik.test', 'Šéfredakce')
      await app.directory.recordGroupName('jinde@vednemesicnik.test', 'Nikde v Přístupu')

      assert.deepEqual(await names(), [
        ['vybor@vednemesicnik.test', 'Výbor redakce 2026'],
        ['sefredakce@vednemesicnik.test', 'Šéfredakce'],
      ])
    } finally {
      await app.close()
    }
  })
})
