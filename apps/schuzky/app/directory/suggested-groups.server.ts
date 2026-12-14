import type { InvitableGroupStore } from '../data/invitable-groups.server.ts'
import { matching } from '../domain/people-search.ts'
import type { SuggestedGroup } from '../domain/public/invitees.ts'
import type { Directory } from './directory.server.ts'

/** How long a group's size and name are kept for the suggestions. */
const KEPT = Temporal.Duration.from({ minutes: 10 })

/** How long a group that could not be read is left out before it is asked about again. */
const PAUSE = Temporal.Duration.from({ seconds: 60 })

type GroupSize = Omit<SuggestedGroup, 'email'>

type Read = { answer: Promise<GroupSize | null>; until: Temporal.Instant }

/**
 * The groups on the allow-list a typed query finds, each with how many members it has (`12b`).
 * They are read and matched here, since Google's own search wants a name's diacritics exactly and
 * counts no members. What is remembered serves the suggestions alone: choosing a group and saving
 * a meeting read it again.
 *
 * A group that cannot be read now is left out, since it could not be invited either.
 */
export function createSuggestedGroups({
  directory,
  invitableGroups,
  now,
}: {
  directory: Pick<Directory, 'members'>
  invitableGroups: Pick<InvitableGroupStore, 'list' | 'recordName'>
  now: () => Temporal.Instant
}): (query: string) => Promise<SuggestedGroup[]> {
  let kept = new Map<string, Read>()

  async function ask(email: string, listedName: string | null): Promise<GroupSize | null> {
    let answer = await directory.members(email)
    if (answer.status !== 'ok') {
      kept.set(email, { answer: Promise.resolve(null), until: now().add(PAUSE) })
      return null
    }
    let { members, name } = answer
    if (name !== null && name !== listedName) await invitableGroups.recordName(email, name)
    return { memberCount: members.length, name: name ?? listedName }
  }

  function sizeOf(email: string, listedName: string | null): Promise<GroupSize | null> {
    let known = kept.get(email)
    if (known !== undefined && Temporal.Instant.compare(now(), known.until) < 0) return known.answer
    let answer = ask(email, listedName)
    kept.set(email, { answer, until: now().add(KEPT) })
    return answer
  }

  return async (query) => {
    let listed = await invitableGroups.list()
    let groups = await Promise.all(
      listed.map(async ({ email, name }) => {
        let size = await sizeOf(email, name)
        return size === null ? [] : [{ email, ...size }]
      }),
    )
    return matching(groups.flat(), query)
  }
}
