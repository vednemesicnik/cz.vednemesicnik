import { createTestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import type {
  FakeAccount,
  FakeGoogle,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import type { FakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'

import { FAKE_ACCOUNTS, FAKE_DOMAIN } from './fake-people.ts'
import { routes } from './routes.ts'

/**
 * Who sets the fake deployment up, as its first administrator. Not one of the accounts the
 * controls offer, so none of them starts with an answer about a group kept from the seed.
 */
export const FAKE_FOUNDER: FakeAccount = {
  email: 'pavel.novy@vednemesicnik.test',
  hostedDomain: FAKE_DOMAIN,
  name: 'Pavel Nový',
}

/** One board for each state Settings and the overview draw. */
const BOARDS = [
  { group: 'vsichni', key: 'spolek', name: 'Spolek' },
  { group: 'sefredaktorstvo', key: 'sefredakce', name: 'Šéfredakce' },
  { group: 'vybor', key: 'vybor', name: 'Výbor' },
  { group: 'grafika', key: 'grafika', name: 'Grafika' },
  { group: 'web', key: 'web', name: 'Web' },
  { group: 'redakce', key: 'redakce', name: 'Redakce' },
]

/**
 * Fills the fake app through its own forms: the administrator of the controls, the boards, one of
 * them closed, and one whose group the membership script stops knowing after it was added.
 */
export async function seedBoards({
  fetch,
  fill,
  google,
  membership,
  origin,
}: {
  fetch: (request: Request) => Promise<Response>
  /** Writes what the boards hold, while every one of them is still open. */
  fill: () => Promise<void>
  google: FakeGoogle & { answerAs(account: FakeAccount | Error): void }
  membership: FakeMembership
  origin: string
}): Promise<void> {
  let founder = createTestBrowser({
    fetch,
    origin,
    signIn: { google, page: routes.signIn.href(), start: routes.google.start.href() },
  })
  await founder.signIn(FAKE_FOUNDER)
  let token = await founder.csrfToken(routes.settings.index.href())

  async function send(path: string, fields: Record<string, string>): Promise<void> {
    let response = await founder.post(path, { _csrf: token, ...fields })
    if (response.status !== 303) throw new Error(`The seed's form ${path} was refused.`)
  }

  await send(routes.settings.admins.add.href(), { email: FAKE_ACCOUNTS.administrator.email })
  for (let { group, key, name } of BOARDS) {
    await send(routes.settings.boards.create.href(), {
      group: `${group}@${FAKE_DOMAIN}`,
      key,
      name,
    })
  }
  await fill()
  await send(routes.settings.boards.close.href({ key: 'redakce' }), {})
  membership.setGroupMode(`grafika@${FAKE_DOMAIN}`, 'unknown-group')
}
