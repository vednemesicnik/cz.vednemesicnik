import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, afterEach, before, describe, it } from 'remix/test'

import {
  createTestBrowser,
  type TestBrowser,
  textOf,
} from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import type { Environment } from '../../environment.server.ts'
import { routes } from '../../routes.ts'
import { createZadosti, type Zadosti } from '../../zadosti.server.ts'

const ORIGIN = 'http://127.0.0.1:44210'

const MARIE: FakeAccount = {
  email: 'marie.horakova@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Marie Horáková',
}
const JAKUB: FakeAccount = {
  email: 'jakub.novak@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Jakub Novák',
}

const ENVIRONMENT: Environment = {
  ADMIN_EMAIL: MARIE.email,
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  DATABASE_PATH: ':memory:',
  NODE_ENV: 'test',
}

const SETTINGS = routes.admin.settings.index.href()

/** The sign-in page as a silent attempt that let nobody in ends on it: no message. */
const QUIET_SIGN_IN = `${routes.admin.signIn.href()}?${new URLSearchParams({ redirectTo: SETTINGS })}`

let google: ReturnType<typeof createFakeGoogle>
let app: Zadosti

function browser(): TestBrowser {
  return createTestBrowser({
    fetch: (request) => app.fetch(request),
    origin: ORIGIN,
    signIn: {
      google,
      page: routes.admin.signIn.href(),
      start: routes.admin.google.start.href(),
    },
  })
}

describe('the administrators’ silent sign-in', () => {
  before(async () => {
    google = createFakeGoogle(MARIE)
    app = await createZadosti(ENVIRONMENT, { fakeGoogle: google })
  })

  afterEach(() => {
    google.answerAs(MARIE)
    google.answerSilentlyAs('login_required')
  })

  after(async () => {
    await app.close()
  })

  it('lets in the administrator Google holds, without the sign-in page', async () => {
    google.answerSilentlyAs('account')

    let { path, response } = await browser().follow(SETTINGS)
    assert.equal(path, SETTINGS)
    assert.match(await textOf(response), /Odhlásit se/)
  })

  it('shows the sign-in page without a message to a member who does not administer', async () => {
    google.answerAs(JAKUB)
    google.answerSilentlyAs('account')

    let { path, response } = await browser().follow(SETTINGS)
    assert.equal(path, QUIET_SIGN_IN)
    assert.doesNotMatch(await textOf(response), /jakub\.novak/)
  })

  it('shows the sign-in page when Google holds no account, once a visit', async () => {
    let visitor = browser()
    assert.equal((await visitor.follow(SETTINGS)).path, QUIET_SIGN_IN)

    google.answerSilentlyAs('account')
    assert.equal((await visitor.follow(SETTINGS)).path, QUIET_SIGN_IN)
  })

  it('signs nobody back in after a sign-out', async () => {
    let administrator = browser()
    await administrator.signIn(MARIE)
    let token = await administrator.csrfToken(SETTINGS)
    await administrator.post(routes.admin.signOut.href(), { _csrf: token })
    google.answerSilentlyAs('account')

    assert.equal((await administrator.follow(SETTINGS)).path, QUIET_SIGN_IN)
  })
})
