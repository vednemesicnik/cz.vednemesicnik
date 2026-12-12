import type {
  Directory,
  DirectoryGroup,
  DirectoryPerson,
  DirectorySearch,
  GroupMembers,
} from './directory.server.ts'

/** A group the fake directory knows: its name and its members' addresses. */
export type FakeDirectoryGroup = { members: readonly string[]; name: string | null }

/** Whether the fake directory answers, switched on `/_fake`. */
export type FakeDirectoryMode = 'answers' | 'unavailable'

export type FakeDirectoryData = {
  groups: Readonly<Record<string, FakeDirectoryGroup>>
  /** Everybody it can name: people on the domain, and outside members of a group. */
  people: readonly DirectoryPerson[]
}

/*
 * The association as the suite and the fake app know it. One group has a member outside the
 * domain, one is not on the allow-list the fake app seeds, so the search must leave it out, and
 * one has no members.
 */
export const FAKE_DIRECTORY: FakeDirectoryData = {
  groups: {
    'redakcni-rada@vednemesicnik.test': {
      members: [
        'eva.kralova@vednemesicnik.test',
        'zdenek.redl@vednemesicnik.test',
        'tomas.benes@vednemesicnik.test',
        'jana.svobodova@vednemesicnik.test',
        'jakub.novak@vednemesicnik.test',
        'marie.horakova@vednemesicnik.test',
        'petra.dvorakova@external.test',
      ],
      name: 'Redakční rada',
    },
    'web@vednemesicnik.test': {
      members: [
        'eva.mala@vednemesicnik.test',
        'tomas.benes@vednemesicnik.test',
        'karel.cerny@vednemesicnik.test',
        'jana.svobodova@vednemesicnik.test',
      ],
      name: 'Redakce webu',
    },
    'sefredakce@vednemesicnik.test': {
      members: ['marie.horakova@vednemesicnik.test'],
      name: 'Šéfredakce',
    },
    'korektury@vednemesicnik.test': { members: [], name: 'Korektury' },
  },
  people: [
    { email: 'marie.horakova@vednemesicnik.test', name: 'Marie Horáková' },
    { email: 'jakub.novak@vednemesicnik.test', name: 'Jakub Novák' },
    { email: 'eva.mala@vednemesicnik.test', name: 'Eva Malá' },
    { email: 'eva.kralova@vednemesicnik.test', name: 'Eva Králová' },
    { email: 'zdenek.redl@vednemesicnik.test', name: 'Zdeněk Redl' },
    { email: 'tomas.benes@vednemesicnik.test', name: 'Tomáš Beneš' },
    { email: 'jana.svobodova@vednemesicnik.test', name: 'Jana Svobodová' },
    { email: 'karel.cerny@vednemesicnik.test', name: 'Karel Černý' },
    { email: 'petra.dvorakova@external.test', name: 'Petra Dvořáková' },
  ],
}

/** The groups of `FAKE_DIRECTORY` the fake app and the suite put on the allow-list. */
export const FAKE_INVITABLE_GROUPS: readonly string[] = [
  'redakcni-rada@vednemesicnik.test',
  'web@vednemesicnik.test',
  'korektury@vednemesicnik.test',
]

/** Folds diacritics and case, so `redl` finds _Redl_ and `kral` finds _Králová_. */
function folded(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/**
 * The directory for the suite and the fake app: its people and groups fixed, its answer switched.
 * A search finds people on `domain` and groups whose name or address contains the text.
 */
export function createFakeDirectory(data: FakeDirectoryData, domain: string) {
  let mode: FakeDirectoryMode = 'answers'
  let groups = new Map(Object.entries(data.groups))
  let names = new Map(data.people.map((person) => [person.email, person.name]))

  let directory: Directory = {
    async lookup(emails) {
      if (mode === 'unavailable') return null
      let found = new Map<string, string>()
      for (let email of emails) {
        let name = names.get(email)
        if (name !== undefined && name !== null) found.set(email, name)
      }
      return found
    },

    async members(group): Promise<GroupMembers> {
      if (mode === 'unavailable') return { status: 'unavailable' }
      let known = groups.get(group)
      if (known === undefined) return { status: 'unknown-group' }
      return {
        members: known.members.map((email) => ({ email, name: names.get(email) ?? null })),
        name: known.name,
        status: 'ok',
      }
    },

    async search(query): Promise<DirectorySearch> {
      if (mode === 'unavailable') return { status: 'unavailable' }
      let text = folded(query.trim())
      let matches = (...values: (string | null)[]) =>
        values.some((value) => value !== null && folded(value).includes(text))
      let people = data.people.filter(
        (person) => person.email.endsWith(`@${domain}`) && matches(person.name, person.email),
      )
      let found: DirectoryGroup[] = [...groups]
        .filter(([email, group]) => matches(group.name, email))
        .map(([email, group]) => ({ email, memberCount: group.members.length, name: group.name }))
      return { groups: found, people, status: 'ok' }
    },
  }

  return {
    directory,
    /** Adds somebody to a group, as Google Workspace would after a meeting was saved. */
    join(group: string, email: string) {
      let known = groups.get(group)
      if (known !== undefined) groups.set(group, { ...known, members: [...known.members, email] })
    },
    get mode() {
      return mode
    },
    /** Gives a group these members, as if Google Workspace had them now. */
    setMembers(group: string, members: readonly string[]) {
      let known = groups.get(group)
      if (known !== undefined) groups.set(group, { ...known, members })
    },
    setMode(next: FakeDirectoryMode) {
      mode = next
    },
  }
}

export type FakeDirectory = ReturnType<typeof createFakeDirectory>
