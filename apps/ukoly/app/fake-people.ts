import type { FakeAccount } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'

/* The people and the groups of the fake app and of the suite. */

/** The domain of the fake deployment. */
export const FAKE_DOMAIN = 'vednemesicnik.test'

/** Who the fake Google can come back as, by the key the controls send. */
export const FAKE_ACCOUNTS = {
  administrator: {
    email: 'marie.horakova@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Marie Horáková',
  },
  member: {
    email: 'jana.novakova@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Jana Nováková',
  },
  editor: {
    email: 'tomas.dvorak@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Tomáš Dvořák',
  },
  outsider: { email: 'eva.mala@vednemesicnik.test', hostedDomain: FAKE_DOMAIN, name: 'Eva Malá' },
  personal: { email: 'petr.svoboda@external.test', hostedDomain: null, name: 'Petr Svoboda' },
} satisfies Record<string, FakeAccount>

/** The groups the fake membership script knows, and who is in each. */
export const FAKE_GROUPS = {
  'grafika@vednemesicnik.test': { members: [], name: 'Grafika' },
  'redakce@vednemesicnik.test': {
    members: [FAKE_ACCOUNTS.administrator.email, FAKE_ACCOUNTS.member.email],
    name: 'Redakce',
  },
  'sefredaktorstvo@vednemesicnik.test': {
    members: [FAKE_ACCOUNTS.editor.email],
    name: 'Šéfredaktorstvo',
  },
  'vsichni@vednemesicnik.test': {
    members: [
      FAKE_ACCOUNTS.administrator.email,
      FAKE_ACCOUNTS.member.email,
      FAKE_ACCOUNTS.editor.email,
    ],
    name: 'Všichni členové spolku',
  },
  'web@vednemesicnik.test': {
    members: [FAKE_ACCOUNTS.administrator.email, FAKE_ACCOUNTS.member.email],
    name: 'Web',
  },
  'vybor@vednemesicnik.test': { members: [FAKE_ACCOUNTS.administrator.email], name: 'Výbor' },
}
