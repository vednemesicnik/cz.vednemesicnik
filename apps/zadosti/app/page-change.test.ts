import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type DrawnPageChange,
  readPageChange,
} from '@vednemesicnik/server-kit/fixtures/page-change.ts'
import {
  createTestBrowser,
  type TestBrowser,
} from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { after, before, describe, it } from 'remix/test'

import { ACCOUNT_KIND } from './domain/request-kinds.ts'
import type { Environment } from './environment.server.ts'
import { routes } from './routes.ts'
import { createZadosti, type Zadosti } from './zadosti.server.ts'

const ORIGIN = 'http://127.0.0.1:44210'
const MARIE: FakeAccount = {
  email: 'marie.horakova@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Marie Horáková',
}
const ENVIRONMENT: Environment = {
  ADMIN_EMAIL: MARIE.email,
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  DATABASE_PATH: ':memory:',
  NODE_ENV: 'test',
}

let app: Zadosti
let browser: TestBrowser

async function read(path: string): Promise<DrawnPageChange> {
  return readPageChange(await (await browser.get(path)).text())
}

describe('a page change that waits or fails in Žádosti', () => {
  before(async () => {
    let google = createFakeGoogle(MARIE)
    /* The dialog of a kind's group opens only where a group can be checked. */
    let membership = createFakeMembership({})
    app = await createZadosti(ENVIRONMENT, { fakeGoogle: google, membership: membership.check })
    browser = createTestBrowser({
      fetch: (request) => app.fetch(request),
      origin: ORIGIN,
      signIn: {
        google,
        page: routes.admin.signIn.href(),
        start: routes.admin.google.start.href(),
      },
    })
    await browser.signIn(MARIE)
  })
  after(() => app.close())

  it('has its line on the applicant’s form, which says a send without an answer itself', async () => {
    let form = await read(routes.form.account.index.href())
    assert.equal(form.isWaitDrawn, true)
    assert.equal(form.failure, null)
  })

  it('has its line on a page of the administration, and says a failure there', async () => {
    let path = routes.admin.settings.index.href()
    let page = await read(path)
    assert.equal(page.isWaitDrawn, true)
    assert.deepEqual(page.failure, { isSendSaidByPage: false, pageHref: path })
  })

  it('says a failure in the dialog that stands over the page', async () => {
    let page = await read(routes.admin.settings.askGroup.href({ kind: ACCOUNT_KIND.id }))
    assert.equal(page.failure, null)
    assert.equal(page.isFailureInDialog, true)
  })
})
