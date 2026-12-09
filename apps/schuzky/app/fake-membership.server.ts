import type {
  MembershipAnswer,
  MembershipCheck,
} from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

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

  let check: MembershipCheck = async (email, group): Promise<MembershipAnswer> => {
    if (mode === 'unavailable') return { status: 'unavailable' }
    let known = groups[group]
    if (mode === 'unknown-group' || known === undefined) return { status: 'unknown-group' }
    if (!known.members.includes(email)) return { groupName: known.name, status: 'not-member' }
    return { displayName: null, groupName: known.name, status: 'member' }
  }

  return {
    check,
    get mode() {
      return mode
    },
    setMode(next: FakeMembershipMode) {
      mode = next
    },
  }
}

export type FakeMembership = ReturnType<typeof createFakeMembership>
