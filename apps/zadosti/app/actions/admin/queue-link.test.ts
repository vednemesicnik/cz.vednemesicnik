import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createTestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createFakeMailer } from '@vednemesicnik/server-kit/mail/fake-mailer.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import { after, describe, it } from 'remix/test'

import { openDatabase } from '../../data/database.server.ts'
import { kindGroups } from '../../data/schema.generated.ts'
import { requestKinds } from '../../domain/request-kinds.ts'
import { routes } from '../../routes.ts'
import { createZadosti } from '../../zadosti.server.ts'

/* The link to a kind's public form in the header of its queue (`24a`). */

const ORIGIN = 'http://127.0.0.1:44210'
const GROUP = 'vyrizuji-vse@vednemesicnik.test'
const KINDS = requestKinds({ hasRoster: true })

/** The administrator, who is not in the group. */
const MARIE: FakeAccount = {
  email: 'marie.horakova@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Marie Horáková',
}
const JANA: FakeAccount = {
  email: 'jana.novakova@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Jana Nováková',
}

const directories: string[] = []

/** The app with every kind decided by one group, opened by `person`, and nothing waiting. */
async function openedBy(person: FakeAccount) {
  let directory = await mkdtemp(join(tmpdir(), 'zadosti-queue-link-'))
  directories.push(directory)
  let path = join(directory, 'zadosti.sqlite')
  let google = createFakeGoogle(person)
  let membership = createFakeMembership({ [GROUP]: { members: [JANA.email], name: 'Vyřizují' } })
  let app = await createZadosti(
    {
      ADMIN_EMAIL: MARIE.email,
      APP_ORIGIN: ORIGIN,
      AUTHORIZED_DOMAIN: 'vednemesicnik.test',
      DATABASE_PATH: path,
      NODE_ENV: 'test',
    },
    {
      fakeGoogle: google,
      kinds: KINDS,
      mailer: createFakeMailer().send,
      membership: membership.check,
    },
  )
  let { close, database } = openDatabase(path)
  for (let { id } of KINDS) {
    await database.create(kindGroups, { group_email: GROUP, id: newRowId(), kind: id })
  }
  await close()
  let browser = createTestBrowser({
    fetch: (request) => app.fetch(request),
    origin: ORIGIN,
    signIn: {
      google,
      page: routes.admin.signIn.href(),
      start: routes.admin.google.start.href(),
    },
  })
  await browser.signIn()
  return { app, browser }
}

after(async () => {
  for (let directory of directories) await rm(directory, { force: true, recursive: true })
})

describe('the link to a queue’s form', () => {
  it('stands in every queue and in every filter of it, at the app’s own address', async () => {
    let { app, browser } = await openedBy(JANA)
    try {
      for (let { formPath, id, shareSentence } of KINDS) {
        let states = id === 'account' || id === 'enrolment' ? ['waiting', 'done', 'declined'] : ['']
        for (let state of states) {
          let path = `/requests?kind=${id}${state === '' ? '' : `&state=${state}`}`
          let page = await (await browser.get(path)).text()
          assert.match(page, /<button[^>]*>.*Kopírovat odkaz na formulář/, path)
          assert.ok(page.includes(`"url":"${ORIGIN}${formPath}"`), path)
          assert.ok(page.includes(`${shareSentence} ${ORIGIN}${formPath}`), path)
          /* Without a script the address stands under the header, and breaks before a slash. */
          assert.ok(
            page.replaceAll(/<!--.*?-->/g, '').includes(`${ORIGIN}<wbr />/form<wbr />/${id}`),
            path,
          )
        }
      }
    } finally {
      await app.close()
    }
  })

  it('is given to nobody who does not decide the kind, the administrator in Settings included', async () => {
    let { app, browser } = await openedBy(MARIE)
    try {
      let own = await (await browser.get('/requests?kind=account')).text()
      let settings = await (await browser.get(routes.admin.settings.index.href())).text()
      assert.match(own, /\/form\/account/)
      for (let { formPath, id } of KINDS) {
        assert.ok(!settings.includes(formPath), id)
        if (id === 'account') continue
        assert.equal((await browser.get(`/requests?kind=${id}`)).status, 404)
        assert.ok(!own.includes(formPath), id)
      }
    } finally {
      await app.close()
    }
  })
})
