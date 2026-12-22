import type { FakeAccount } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'

/* The people and groups of the fake deployment (`pnpm app:fake`), all of them made up. */

/** The domain of the fake deployment, and its administrator. */
export const FAKE_DOMAIN = 'vednemesicnik.test'

/** Who the fake Google can come back as, by the key the controls send. */
export const FAKE_ACCOUNTS = {
  administrator: {
    email: 'marie.horakova@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Marie Horáková',
  },
  decider: {
    email: 'jana.novakova@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Jana Nováková',
  },
  member: {
    email: 'jakub.novak@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Jakub Novák',
  },
  /** Decides the donation requests, once Settings give them `FAKE_DONATION_GROUP`. */
  donationDecider: {
    email: 'tomas.dvorak@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Tomáš Dvořák',
  },
  personal: { email: 'petr.maly@external.test', hostedDomain: null, name: 'Petr Malý' },
} satisfies Record<string, FakeAccount>

/** The groups a kind's queue can be given in Settings, which the fake membership script knows. */
export const FAKE_ACCOUNT_GROUP = 'ucty-spravci@vednemesicnik.test'
export const FAKE_DONATION_GROUP = 'dary-vyrizeni@vednemesicnik.test'

/** The groups the fake membership script knows, and who is in each. */
export const FAKE_GROUPS = {
  [FAKE_ACCOUNT_GROUP]: { members: [FAKE_ACCOUNTS.decider.email], name: 'Správci účtů' },
  [FAKE_DONATION_GROUP]: {
    members: [FAKE_ACCOUNTS.donationDecider.email],
    name: 'Vyřizování darů',
  },
}

/** Who the seeded requests come from, in turn; past the last, the addresses take a number. */
export const APPLICANTS: readonly { email: string; firstName: string; lastName: string }[] = [
  { email: 'tereza.vlkova', firstName: 'Tereza', lastName: 'Vlková' },
  { email: 'ondrej.benes', firstName: 'Ondřej', lastName: 'Beneš' },
  { email: 'klara.dvorakova', firstName: 'Klára', lastName: 'Dvořáková' },
]
