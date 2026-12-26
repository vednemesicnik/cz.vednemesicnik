import type { MembershipAnswer, MembershipCheck } from './group-membership.server.ts'

/** A group the fake service knows: its name in Google Workspace and who is in it. */
export type FakeGroup = { members: readonly string[]; name: string | null }

/**
 * How the fake service answers: as its groups say, as a service that does not answer, or as one
 * whose `allowedGroups` holds none of them.
 */
export type FakeMembershipMode = 'answers' | 'unavailable' | 'unknown-group'

/**
 * `SCRIPT__Auth__Group_Membership` for the suite and the fake app: the groups it knows by address,
 * and a mode switched on `/_fake`. A group it does not know answers `unknown-group`, as the real
 * service answers one missing from its `allowedGroups`.
 */
export function createFakeMembership(groups: Readonly<Record<string, FakeGroup>>) {
  let mode: FakeMembershipMode = 'answers'
  let groupModes = new Map<string, FakeMembershipMode>()
  let known = new Map(Object.entries(groups))

  let check: MembershipCheck = async (email, group): Promise<MembershipAnswer> => {
    let answersAs = groupModes.get(group) ?? mode
    if (answersAs === 'unavailable') return { status: 'unavailable' }
    let found = known.get(group)
    if (answersAs === 'unknown-group' || found === undefined) return { status: 'unknown-group' }
    if (!found.members.includes(email)) return { groupName: found.name, status: 'not-member' }
    return { displayName: null, groupName: found.name, status: 'member' }
  }

  return {
    check,
    get mode() {
      return mode
    },
    /** Who is in a group the service knows, from its next answer on. */
    setMembers(group: string, members: readonly string[]) {
      known.set(group, { members, name: known.get(group)?.name ?? null })
    },
    /** How the service answers about one group, whatever its mode; `null` leaves it to the mode. */
    setGroupMode(group: string, next: FakeMembershipMode | null) {
      if (next === null) groupModes.delete(group)
      else groupModes.set(group, next)
    },
    setMode(next: FakeMembershipMode) {
      mode = next
    },
  }
}

export type FakeMembership = ReturnType<typeof createFakeMembership>
