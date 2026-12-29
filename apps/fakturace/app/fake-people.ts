import type { FakeAccount } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'

/* The people and the group of the fake app and of the suite. */

/** The domain of the fake deployment. */
export const FAKE_DOMAIN = 'vednemesicnik.test'

/** The group of the fake deployment, `AUTHORIZED_GROUP`. */
export const FAKE_GROUP = `fakturace@${FAKE_DOMAIN}`

/** Who the fake Google can come back as, by the key the controls send. */
export const FAKE_ACCOUNTS = {
  editor: {
    email: 'marie.horakova@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Marie Horáková',
  },
  colleague: {
    email: 'jana.novakova@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Jana Nováková',
  },
  outsider: { email: 'eva.mala@vednemesicnik.test', hostedDomain: FAKE_DOMAIN, name: 'Eva Malá' },
  personal: { email: 'petr.svoboda@external.test', hostedDomain: null, name: 'Petr Svoboda' },
} satisfies Record<string, FakeAccount>

/** The groups the fake membership service knows, and who is in each. */
export const FAKE_GROUPS = {
  [FAKE_GROUP]: {
    members: [FAKE_ACCOUNTS.editor.email, FAKE_ACCOUNTS.colleague.email],
    name: 'Fakturace',
  },
}
