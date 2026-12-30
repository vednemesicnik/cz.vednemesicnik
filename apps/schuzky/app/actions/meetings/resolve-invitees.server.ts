import { isEmailShaped } from '@vednemesicnik/ui/public/email-shape.ts'
import type { PeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'

import type { InvitableGroupStore } from '../../data/invitable-groups.server.ts'
import type { NewInvitee } from '../../data/meetings.server.ts'
import type { Directory } from '../../directory/directory.server.ts'
import {
  type ChosenPerson,
  everyoneChosen,
  type InvitedPerson,
  type InviteeChoice,
  isOnDomainOf,
  MAX_INVITEES,
  normalizeAddress,
} from '../../domain/public/invitees.ts'

/**
 * How long one save may spend reading groups, however many it names, so that it ends within the
 * proxy's minute with the list of people, a new token and the form drawn again beside it.
 */
const RESOLVE_TIMEOUT_MS = 15_000

/** How long a form drawn again waits for its groups' members; a group without them is still drawn. */
const CHOICES_TIMEOUT_MS = 5_000

/** The members of each group the directory has listed, by the group's address. */
export type ListedGroups = Map<string, { members: InvitedPerson[]; name: string | null }>

/** The people and groups a form asked for, as it sends them. */
export type AskedInvitees = { groups: string[]; invitees: string[] }

export type ResolvedInvitees = {
  /** What was asked, with a group typed as a person moved among the groups. */
  asked: AskedInvitees
  listed: ListedGroups
  outcome:
    | { people: ChosenPerson[]; status: 'resolved' }
    /** Not on the allow-list, or no group at all: it may not be invited. */
    | { group: string; status: 'refused' }
    /** On the domain, and neither a person in the directory nor a group whose members it shows. */
    | { email: string; status: 'unknown-address' }
    | { status: 'unavailable' }
}

export type InviteeResolver = {
  /**
   * The chips of a form drawn again: people by the names the directory gives, as many as a meeting
   * holds and the rest by their address, groups with their members where they are in `listed` or
   * may be listed now.
   */
  choicesOf(asked: AskedInvitees, listed: ListedGroups): Promise<InviteeChoice[]>
  /** People as the store takes them: a domain name from the directory, a guest without one. */
  named(people: readonly ChosenPerson[]): Promise<NewInvitee[]>
  /**
   * Everybody `people` and `groups` bring, each once, every group expanded now. `asked` is the
   * form they were read from. `invited` are already in the meeting: they are skipped later, so
   * nobody asks whether the directory still knows them.
   */
  resolve(
    people: readonly string[],
    groups: readonly string[],
    asked: AskedInvitees,
    invited?: ReadonlySet<string>,
  ): Promise<ResolvedInvitees>
}

/** Who a form invites, for _Nová schůzka_ (`12a`) and _Pozvat další_ (`14l`). */
export function createInviteeResolver({
  directory,
  domain,
  invitableGroups,
  signedIn,
}: {
  directory: Directory
  /** Without the `@`. */
  domain: string
  invitableGroups: Pick<InvitableGroupStore, 'emails'>
  /** Who has signed in here, as long as the app keeps them. */
  signedIn: Pick<PeopleStore, 'find'>
}): InviteeResolver {
  return {
    async choicesOf(asked, listed) {
      let people = [...new Set(asked.invitees.map(normalizeAddress))].filter(isEmailShaped)
      let onDomain = people.filter((email) => isOnDomainOf(email, domain))
      let names = (await directory.lookup(onDomain.slice(0, MAX_INVITEES))) ?? new Map()
      let groups = [...new Set(asked.groups.map(normalizeAddress))].filter(isEmailShaped)
      let allowed = await invitableGroups.emails()
      let deadline = AbortSignal.timeout(CHOICES_TIMEOUT_MS)
      let groupChoices: InviteeChoice[] = []
      for (let email of groups) {
        let known = listed.get(email)
        if (known === undefined && allowed.has(email)) {
          let answer = await directory.members(email, deadline)
          if (answer.status === 'ok') {
            known = {
              members: answer.members.map((member) => ({
                email: normalizeAddress(member.email),
                name: member.name,
              })),
              name: answer.name,
            }
          }
        }
        groupChoices.push({
          email,
          kind: 'group',
          members: known?.members ?? null,
          name: known?.name ?? null,
        })
      }
      return [
        ...people.map((email): InviteeChoice => ({
          email,
          kind: 'person',
          name: names.get(email) ?? null,
        })),
        ...groupChoices,
      ]
    },

    async named(people) {
      let onDomain = people
        .map((person) => person.email)
        .filter((email) => isOnDomainOf(email, domain))
      let names = (await directory.lookup(onDomain)) ?? new Map<string, string | null>()
      return people.map(({ email, name, viaGroup }): NewInvitee => {
        let isDomain = isOnDomainOf(email, domain)
        return {
          email,
          kind: isDomain ? 'domain' : 'guest',
          name: isDomain ? (names.get(email) ?? name) : null,
          viaGroup,
        }
      })
    },

    async resolve(people, groups, asked, invited = new Set()) {
      let listed: ListedGroups = new Map()
      let deadline = AbortSignal.timeout(RESOLVE_TIMEOUT_MS)
      let allowed = await invitableGroups.emails()

      function moveToGroups(email: string): void {
        people = people.filter((person) => person !== email)
        if (!groups.includes(email)) groups = [...groups, email]
        asked = {
          groups: asked.groups.some((value) => normalizeAddress(value) === email)
            ? asked.groups
            : [...asked.groups, email],
          invitees: asked.invitees.filter((value) => normalizeAddress(value) !== email),
        }
      }

      /* A group's address typed or pasted as a person is still a group. One on the allow-list goes
         with the groups without asking anybody. */
      for (let email of people) if (allowed.has(email)) moveToGroups(email)

      /* Any other address on the domain that the directory has no person for is asked for as a
         group, and one it lists goes with the groups too, to the allow-list. One that is neither
         could not vote, so it is refused, unless its owner has signed in here lately, which a new
         account may do before Google puts it into the directory. An address the directory does not answer
         about is saved as it is. */
      let domainPeople = people.filter(
        (email) => isOnDomainOf(email, domain) && !invited.has(email),
      )
      let known = domainPeople.length === 0 ? null : await directory.lookup(domainPeople)
      if (known !== null) {
        for (let email of domainPeople) {
          if (known.has(email)) continue
          let answer = await directory.members(email, deadline)
          if (answer.status === 'unavailable') continue
          if (answer.status === 'unknown-group') {
            if ((await signedIn.find(email)) !== null) continue
            return {
              asked,
              listed,
              // Only a group can have another one nested in it.
              outcome:
                answer.closedGroup === null
                  ? { email, status: 'unknown-address' }
                  : { group: email, status: 'refused' },
            }
          }
          moveToGroups(email)
        }
      }

      for (let group of groups) {
        let answer = allowed.has(group) ? await directory.members(group, deadline) : null
        if (answer === null || answer.status === 'unknown-group') {
          return { asked, listed, outcome: { group, status: 'refused' } }
        }
        if (answer.status === 'unavailable') {
          return { asked, listed, outcome: { status: 'unavailable' } }
        }
        listed.set(group, { members: answer.members, name: answer.name })
      }

      let chosen = everyoneChosen([
        ...people.map((email): InviteeChoice => ({ email, kind: 'person', name: null })),
        ...groups.map((email): InviteeChoice => ({
          email,
          kind: 'group',
          members: listed.get(email)?.members ?? [],
          name: listed.get(email)?.name ?? null,
        })),
      ])
      return { asked, listed, outcome: { people: chosen, status: 'resolved' } }
    },
  }
}
