/*
 * The association's directory as Schůzky asks it: people on the domain and Google groups, read as
 * `schuzky.app@` (`google-workspace.md` § Directory). The app only ever talks to this interface;
 * the suite and the fake app hand in `createFakeDirectory()`, and production answers
 * `directoryUnavailable` until the real adapter arrives (#1300).
 *
 * Which groups a meeting may invite is not the directory's call: the app filters every answer by
 * its own allow-list (`invitable_groups`) before anything is shown or saved.
 */

/** A person on the domain, or a member of a group, who may be outside it. */
export type DirectoryPerson = { email: string; name: string | null }

/** A group the search found, with how many members it has now. */
export type DirectoryGroup = { email: string; memberCount: number; name: string | null }

/**
 * What a search for typed text found: people on the domain, the app's own accounts left out, and
 * groups. `unavailable` when the directory did not answer.
 */
export type DirectorySearch =
  | { groups: DirectoryGroup[]; people: DirectoryPerson[]; status: 'ok' }
  | { status: 'unavailable' }

/** A group's members now, external addresses included. */
export type GroupMembers =
  | { members: DirectoryPerson[]; name: string | null; status: 'ok' }
  | { status: 'unavailable' }
  | { status: 'unknown-group' }

export type Directory = {
  /** Names of addresses on the domain, as far as the directory knows them; `null` when it did not answer. */
  lookup(emails: readonly string[]): Promise<Map<string, string> | null>
  members(group: string): Promise<GroupMembers>
  search(query: string): Promise<DirectorySearch>
}

/** The directory while the app has no account to read it with: it never answers. */
export const directoryUnavailable: Directory = {
  lookup: async () => null,
  members: async () => ({ status: 'unavailable' }),
  search: async () => ({ status: 'unavailable' }),
}
