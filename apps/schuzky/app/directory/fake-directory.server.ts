import { isOnDomainOf } from '../domain/public/invitees.ts'
import { matching } from '../domain/people-search.ts'
import type { Directory, DirectoryPerson, GroupMembers } from './directory.server.ts'

/**
 * A group the fake directory knows: its name and its members' addresses, a group's among them for
 * one nested in it.
 */
export type FakeDirectoryGroup = {
  /** Its members are not for everybody on the domain, so it reads as one that does not exist. */
  isClosed?: boolean
  members: readonly string[]
  name: string | null
}

/** Whether the fake directory answers, switched on `/_fake`. */
export type FakeDirectoryMode = 'answers' | 'answers-late' | 'unavailable'

/** How long `answers-late` takes, so that the wait in Settings can be seen. */
const LATE_MS = 4_000

export type FakeDirectoryData = {
  groups: Readonly<Record<string, FakeDirectoryGroup>>
  /** Everybody it can name: people on the domain, and outside members of a group. */
  people: readonly DirectoryPerson[]
}

/*
 * The association as the suite and the fake app know it. One group has a member outside the
 * domain, one has no members, one is closed and one has it nested. Šéfredakce and the last two are
 * not on the allow-list the fake app seeds, so the search leaves them out.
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
    'vedeni@vednemesicnik.test': {
      isClosed: true,
      members: ['marie.horakova@vednemesicnik.test', 'jakub.novak@vednemesicnik.test'],
      name: 'Vedení spolku',
    },
    'vsichni@vednemesicnik.test': {
      members: [
        'redakcni-rada@vednemesicnik.test',
        'web@vednemesicnik.test',
        'vedeni@vednemesicnik.test',
      ],
      name: 'Všichni ve spolku',
    },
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
export const FAKE_INVITABLE_GROUPS: readonly { email: string; name: string }[] = [
  { email: 'redakcni-rada@vednemesicnik.test', name: 'Redakční rada' },
  { email: 'web@vednemesicnik.test', name: 'Redakce webu' },
  { email: 'korektury@vednemesicnik.test', name: 'Korektury' },
]

/** The directory for the suite and the fake app: its people and groups fixed, its answer switched. */
export function createFakeDirectory(data: FakeDirectoryData, domain: string) {
  let mode: FakeDirectoryMode = 'answers'
  let groups = new Map(Object.entries(data.groups))
  let names = new Map(data.people.map((person) => [person.email, person.name]))
  let onDomain = data.people.filter((person) => isOnDomainOf(person.email, domain))

  /** Whether the directory answers, once it would. */
  async function isAnswering(): Promise<boolean> {
    if (mode === 'answers-late') await new Promise((resolve) => setTimeout(resolve, LATE_MS))
    return mode !== 'unavailable'
  }

  let directory: Directory = {
    async lookup(emails) {
      if (!(await isAnswering())) return null
      return new Map(
        onDomain
          .filter((person) => emails.includes(person.email))
          .map((person) => [person.email, person.name]),
      )
    },

    async members(group): Promise<GroupMembers> {
      if (!(await isAnswering())) return { status: 'unavailable' }
      let emails = new Set<string>()
      let waiting = [group]
      for (let email of waiting) {
        let known = groups.get(email)
        if (known === undefined || known.isClosed === true) {
          return { closedGroup: email === group ? null : email, status: 'unknown-group' }
        }
        for (let member of known.members) {
          if (!groups.has(member)) emails.add(member)
          else if (!waiting.includes(member)) waiting.push(member)
        }
      }
      return {
        members: [...emails].map((email) => ({ email, name: names.get(email) ?? null })),
        name: groups.get(group)?.name ?? null,
        status: 'ok',
      }
    },

    async searchPeople(query) {
      return (await isAnswering()) ? matching(onDomain, query) : null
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
    /** Closes a group's members to the domain, as its owner would in Google Workspace. */
    close(group: string) {
      let known = groups.get(group)
      if (known !== undefined) groups.set(group, { ...known, isClosed: true })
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
