import type { InvitableGroupStore } from '../data/invitable-groups.server.ts'
import { matching } from '../domain/people-search.ts'
import type { SuggestedGroup } from '../domain/public/invitees.ts'
import type { Directory } from './directory.server.ts'

/** How long a group's size and name are kept for the suggestions. */
const KEPT = Temporal.Duration.from({ minutes: 10 })

/** How long a group that could not be read is left out before it is asked about again. */
const PAUSE = Temporal.Duration.from({ seconds: 60 })

/** How long a search waits for groups being read; one that comes later serves the next search. */
const WAIT_MS = 2_000

type GroupSize = Omit<SuggestedGroup, 'email'>

type Read = { answer: Promise<GroupSize | null>; until: Temporal.Instant }

/**
 * The groups on the allow-list a typed query finds, each with how many members it has (`12b`).
 * They are read and matched here, since Google's own search wants a name's diacritics exactly and
 * counts no members. What is remembered serves the suggestions alone: choosing a group and saving
 * a meeting read it again.
 *
 * A group that cannot be read now is left out, since it could not be invited either, and so is one
 * whose reading takes long, so that the people found do not wait for it.
 */
export function createSuggestedGroups({
  directory,
  invitableGroups,
  now,
  waitMs = WAIT_MS,
}: {
  directory: Pick<Directory, 'members'>
  invitableGroups: Pick<InvitableGroupStore, 'list' | 'recordName'>
  now: () => Temporal.Instant
  waitMs?: number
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
    // A reading that broke is nothing to remember.
    answer.catch(() => {
      kept.delete(email)
      console.error('[directory] The size of a group to invite could not be read')
    })
    return answer
  }

  return async (query) => {
    let listed = await invitableGroups.list()
    let timer: ReturnType<typeof setTimeout> | undefined
    let tooLate = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), waitMs)
    })
    try {
      let groups = await Promise.all(
        listed.map(async ({ email, name }) => {
          let size = await Promise.race([sizeOf(email, name), tooLate])
          return size === null ? [] : [{ email, ...size }]
        }),
      )
      return matching(groups.flat(), query)
    } finally {
      clearTimeout(timer)
    }
  }
}
