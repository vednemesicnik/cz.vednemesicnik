import { insertPerson } from './data/roster-people.server.ts'
import { createRosterRoleStore } from './data/roster-roles.server.ts'
import { rosterPeople, rosterRoles } from './data/schema.generated.ts'
import { SEEDED_AT, type TestApp } from './test-app.server.ts'

/** The newsroom's roles in the web's order, each with its heading there. */
const ROLES = {
  'Šéfredaktorka/šéfredaktor': 'Šéfredakce',
  'Redaktorka/redaktor': 'Redakce',
  'Korektorka/korektor': 'Korektura',
  'Grafička/grafik': 'Grafika a sazba',
  'Ilustrátorka/ilustrátor': 'Ilustrace',
  'Fotografka/fotograf': 'Fotografie',
  'Správkyně/správce sociálních sítí': 'Sociální sítě',
  'Poradkyně/poradce': 'Radí nám',
}

type SeededPerson = {
  emails: string[]
  isInNewsroom: boolean
  joinedOn?: string
  leftOn?: string
  name: string
  roles: (keyof typeof ROLES)[]
}

/** Fictional people only: seven in the newsroom, four outside it, some with a day nobody knows. */
const PEOPLE: SeededPerson[] = [
  {
    emails: ['eva.adamova@vednemesicnik.test'],
    isInNewsroom: true,
    joinedOn: '2023-09-01',
    name: 'Eva Adamová',
    roles: ['Redaktorka/redaktor', 'Korektorka/korektor'],
  },
  {
    emails: ['ondrej.benes@vednemesicnik.test', 'benes.kresli@external.test'],
    isInNewsroom: true,
    joinedOn: '2022-02-12',
    name: 'Ondřej Beneš',
    roles: [
      'Redaktorka/redaktor',
      'Ilustrátorka/ilustrátor',
      'Fotografka/fotograf',
      'Správkyně/správce sociálních sítí',
    ],
  },
  {
    emails: ['klara.dvorakova@vednemesicnik.test'],
    isInNewsroom: true,
    joinedOn: '2025-10-03',
    name: 'Klára Dvořáková',
    roles: [],
  },
  {
    emails: ['marie@vednemesicnik.test'],
    isInNewsroom: true,
    joinedOn: '2021-09-01',
    name: 'Marie Horáková',
    roles: ['Šéfredaktorka/šéfredaktor', 'Redaktorka/redaktor'],
  },
  {
    emails: [],
    isInNewsroom: true,
    joinedOn: '2026-03-15',
    name: 'Matyáš Kučera',
    roles: ['Fotografka/fotograf'],
  },
  {
    emails: ['tereza.mala@external.test'],
    isInNewsroom: true,
    name: 'Tereza Malá',
    roles: ['Grafička/grafik'],
  },
  {
    emails: ['jakub@vednemesicnik.test'],
    isInNewsroom: true,
    joinedOn: '2022-09-01',
    name: 'Jakub Novák',
    roles: ['Korektorka/korektor', 'Správkyně/správce sociálních sítí'],
  },
  {
    emails: ['alzbeta.cerna@external.test'],
    isInNewsroom: false,
    joinedOn: '2022-09-01',
    leftOn: '2026-06-30',
    name: 'Alžběta Černá',
    roles: ['Redaktorka/redaktor'],
  },
  {
    emails: ['vojtech.holub@external.test'],
    isInNewsroom: false,
    name: 'Vojtěch Holub',
    roles: ['Grafička/grafik', 'Ilustrátorka/ilustrátor'],
  },
  { emails: [], isInNewsroom: false, name: 'Jan Říha', roles: [] },
  {
    emails: ['barbora.simkova@external.test'],
    isInNewsroom: false,
    joinedOn: '2024-02-12',
    leftOn: '2026-06-30',
    name: 'Barbora Šimková',
    roles: ['Redaktorka/redaktor'],
  },
]

/** The roster of a newsroom that has kept it for a while. */
export async function seedRoster(app: TestApp): Promise<void> {
  let store = createRosterRoleStore(app.database)
  let roleIds = new Map<string, string>()
  for (let [name, webLabel] of Object.entries(ROLES)) {
    let outcome = await store.add({ name, webLabel })
    if (outcome.kind !== 'added') throw new Error(`The roster has a role named ${name} already.`)
    roleIds.set(name, outcome.id)
  }
  for (let { joinedOn = null, leftOn = null, roles, ...person } of PEOPLE) {
    let id = await insertPerson(app.database, {
      ...person,
      at: SEEDED_AT,
      by: { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' },
      joinedOn,
      roleIds: roles.flatMap((name) => roleIds.get(name) ?? []),
    })
    if (leftOn !== null) await app.database.update(rosterPeople, id, { left_on: leftOn })
  }
}

const FIRST_NAMES = ['Adam', 'Cyril', 'Daniel', 'Filip', 'Hynek', 'Karel', 'Marek']
const SURNAMES = ['Bartoš', 'Čapek', 'Hrubý', 'Jelínek', 'Kolář', 'Pokorný', 'Šťastný', 'Zeman']

/** Adds fictional people until `count` stand in the state, each under a name of their own. */
export async function seedMorePeople(
  app: TestApp,
  { count, isInNewsroom }: { count: number; isInNewsroom: boolean },
): Promise<void> {
  let roles = await app.database.query(rosterRoles).all()
  let people = await app.database.query(rosterPeople).all()
  let names = new Set(people.map((person) => person.name))
  let missing = count - people.filter((person) => person.is_in_newsroom === isInNewsroom).length
  for (let number = 0; missing > 0 && number < FIRST_NAMES.length * SURNAMES.length; number += 1) {
    let surname = SURNAMES[number % SURNAMES.length]
    let first = FIRST_NAMES[(Math.floor(number / SURNAMES.length) + number) % FIRST_NAMES.length]
    /* The two states share no name. */
    let name = isInNewsroom ? `${first} ${surname}` : `${first} Pavel ${surname}`
    if (names.has(name)) continue
    missing -= 1
    await insertPerson(app.database, {
      at: SEEDED_AT,
      by: { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' },
      emails: [`${isInNewsroom ? 'v-redakci' : 'mimo'}-${number + 1}@external.test`],
      isInNewsroom,
      joinedOn: '2024-09-01',
      name,
      roleIds: roles.length === 0 ? [] : [roles[number % roles.length].id],
    })
  }
}
