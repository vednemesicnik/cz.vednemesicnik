import type { FakeAccount } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'

import type { FakeRosterPerson } from './roster/fake-roster.server.ts'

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
  /** Decides the enrolments, once Settings give them `FAKE_ENROLMENT_GROUP`. */
  enrolmentDecider: {
    email: 'eva.kralova@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Eva Králová',
  },
  /** Decides the applications for membership, once Settings give them `FAKE_MEMBERSHIP_GROUP`. */
  membershipDecider: {
    email: 'vera.mala@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Věra Malá',
  },
  personal: { email: 'petr.maly@external.test', hostedDomain: null, name: 'Petr Malý' },
} satisfies Record<string, FakeAccount>

/** The groups a kind's queue can be given in Settings, which the fake membership script knows. */
export const FAKE_ACCOUNT_GROUP = 'ucty-spravci@vednemesicnik.test'
export const FAKE_DONATION_GROUP = 'dary-vyrizeni@vednemesicnik.test'
export const FAKE_ENROLMENT_GROUP = 'sefredakce@vednemesicnik.test'
export const FAKE_MEMBERSHIP_GROUP = 'clenstvi-vyrizeni@vednemesicnik.test'

/** The groups the fake membership script knows, and who is in each. */
export const FAKE_GROUPS = {
  [FAKE_ACCOUNT_GROUP]: { members: [FAKE_ACCOUNTS.decider.email], name: 'Správci účtů' },
  [FAKE_DONATION_GROUP]: {
    members: [FAKE_ACCOUNTS.donationDecider.email],
    name: 'Vyřizování darů',
  },
  [FAKE_ENROLMENT_GROUP]: {
    members: [FAKE_ACCOUNTS.enrolmentDecider.email],
    name: 'Šéfredakce',
  },
  [FAKE_MEMBERSHIP_GROUP]: {
    members: [FAKE_ACCOUNTS.membershipDecider.email],
    name: 'Vedení spolku',
  },
}

/** Who the seeded requests come from, in turn; past the last, the addresses take a number. */
export const APPLICANTS: readonly { email: string; firstName: string; lastName: string }[] = [
  { email: 'tereza.vlkova', firstName: 'Tereza', lastName: 'Vlková' },
  { email: 'ondrej.benes', firstName: 'Ondřej', lastName: 'Beneš' },
  { email: 'klara.dvorakova', firstName: 'Klára', lastName: 'Dvořáková' },
]

/** Who the seeded enrolments come from, in turn: with an interest, with none, from abroad. */
export const ENROLLEES: readonly {
  email: string
  firstName: string
  interest: string
  lastName: string
  phone: string
}[] = [
  {
    email: 'jan.kovar',
    firstName: 'Jan',
    interest: 'Psaní reportáží a rozhovorů, občas focení.',
    lastName: 'Kovář',
    phone: '604 123 456',
  },
  {
    email: 'lucie.pokorna',
    firstName: 'Lucie',
    interest: '',
    lastName: 'Pokorná',
    phone: '+420 777 123 456',
  },
  {
    email: 'marie-magdalena.novakova-dvorakova',
    firstName: 'Marie Magdaléna',
    interest: 'Korektury.\nMůžu i v angličtině.',
    lastName: 'Nováková-Dvořáková',
    phone: '+421 905 123 456',
  },
  {
    email: 'petr.novotny',
    firstName: 'Petr',
    interest: 'Fotky z akcí.',
    lastName: 'Novotný',
    phone: '602 123 456',
  },
]

/** Who applies for membership in the seeds, in turn: two adults and one who is not 18 yet. */
export const CANDIDATES: readonly {
  address: string
  age: number
  email: string
  firstName: string
  lastName: string
  phone: string
}[] = [
  {
    address: 'Květná 12, 370 01 České Budějovice',
    age: 19,
    email: 'adam.rezek',
    firstName: 'Adam',
    lastName: 'Řezek',
    phone: '604 123 456',
  },
  {
    address: 'Lipová 3, 373 41 Hluboká nad Vltavou',
    age: 16,
    email: 'nela.ticha',
    firstName: 'Nela',
    lastName: 'Tichá',
    phone: '',
  },
  {
    address: 'Horní 245/7, 381 01 Český Krumlov',
    age: 22,
    email: 'marie-magdalena.novakova-dvorakova',
    firstName: 'Marie Magdaléna',
    lastName: 'Nováková-Dvořáková',
    phone: '+421 905 123 456',
  },
]

/**
 * Who is on the fake roster: nobody like the first of `ENROLLEES`, the second who left, for the third
 * somebody of another name with the address and a namesake, and for the fourth two namesakes.
 */
export const FAKE_ROSTER: readonly FakeRosterPerson[] = [
  {
    emails: ['lucie.pokorna@external.test'],
    isInNewsroom: false,
    joinedOn: Temporal.PlainDate.from('2023-09-01'),
    leftOn: Temporal.PlainDate.from('2026-06-30'),
    name: 'Lucie Pokorná',
    roles: ['Redaktorka/redaktor'],
  },
  {
    emails: ['marie-magdalena.novakova-dvorakova@external.test', 'marie.novakova@external.test'],
    isInNewsroom: true,
    joinedOn: Temporal.PlainDate.from('2025-09-01'),
    leftOn: null,
    name: 'Marie Nováková',
    roles: ['Korektorka/korektor'],
  },
  {
    emails: ['magdalena@external.test'],
    isInNewsroom: false,
    joinedOn: null,
    leftOn: null,
    name: 'Marie Magdaléna Nováková-Dvořáková',
    roles: [],
  },
  {
    emails: ['petr.novotny@vednemesicnik.test'],
    isInNewsroom: true,
    joinedOn: Temporal.PlainDate.from('2025-09-01'),
    leftOn: null,
    name: 'Petr Novotný',
    roles: ['Fotografka/fotograf'],
  },
  {
    emails: [],
    isInNewsroom: false,
    joinedOn: null,
    leftOn: Temporal.PlainDate.from('2024-06-30'),
    name: 'Petr Novotný',
    roles: ['Redaktorka/redaktor'],
  },
]
