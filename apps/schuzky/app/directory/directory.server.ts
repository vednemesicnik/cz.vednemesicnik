/*
 * The association's directory as Schůzky asks it: people on the domain and Google groups, read as
 * `schuzky.app@` (`google-workspace.md` § Directory). The app only ever talks to this interface:
 * `createGoogleDirectory()` stands behind it, and the suite and the fake app hand in
 * `createFakeDirectory()`.
 *
 * Which groups a meeting may invite is not the directory's call: the app filters every answer by
 * its own allow-list (`invitable_groups`) before anything is shown or saved.
 */

/** A person on the domain, or a member of a group, who may be outside it. */
export type DirectoryPerson = { email: string; name: string | null }

/** A group's members now, everybody once, nested groups expanded and external addresses included. */
export type GroupMembers =
  | { members: DirectoryPerson[]; name: string | null; status: 'ok' }
  | { status: 'unavailable' }
  /**
   * No group whose members everybody on the domain can see. Google answers the same for one that
   * does not exist and for one that keeps its members to itself; one with a member who cannot be
   * invited, such as the whole domain, is here too.
   */
  | {
      /** The nested group whose members cannot be read; `null` when it is the group asked for. */
      closedGroup: string | null
      status: 'unknown-group'
    }

export type Directory = {
  /**
   * Who of these addresses on the domain is a person somebody can invite, each with the name the
   * directory gives; `null` when it did not answer.
   */
  lookup(emails: readonly string[]): Promise<Map<string, string | null> | null>
  /** @param deadline Ends the reading as `unavailable`, beside the directory's own time for a group. */
  members(group: string, deadline?: AbortSignal): Promise<GroupMembers>
  /**
   * People on the domain whose name or address has every word of the query, the best match first
   * and the apps' own accounts left out; `null` when the directory did not answer.
   */
  searchPeople(query: string): Promise<DirectoryPerson[] | null>
}
