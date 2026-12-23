import type { Database } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { type Applicant, type EnrolmentCandidate, findCandidates } from '../domain/enrolment.ts'
import type { RosterPerson, RosterRole } from '../domain/roster.ts'
import { day } from '../domain/suggestion-rule.ts'
import { stamp } from '../domain/time.ts'
import {
  addEmail,
  type Change,
  changeColumns,
  changeState,
  insertPerson,
  readPeople,
  readRoles,
  toRole,
} from './roster-people.server.ts'
import {
  rosterEnrolmentRoles,
  rosterEnrolments,
  type RosterEnrolmentsRow,
  rosterPeople,
  rosterPersonRoles,
} from './schema.generated.ts'

/** What an acceptance wrote: whom it reached, how, and the roles chosen then. */
export type Acceptance = {
  /** The person's name on the roster now, which need not be the applicant's. */
  name: string
  outcome: RosterEnrolmentsRow['outcome']
  roles: string[]
}

/** What the enrolment wrote before; `erased` when the person was erased from the roster since. */
export type EarlierWrite = { acceptance: Acceptance; kind: 'accepted' } | { kind: 'erased' }

export type AcceptOutcome =
  /** `isRepeated` when an earlier call wrote it, whatever this one chose. */
  | { acceptance: Acceptance; isRepeated: boolean; kind: 'accepted' }
  /** An earlier call wrote it, the person was erased since, and this one brought nobody back. */
  | { kind: 'erased' }
  /** The roster is not as the editor saw it, and nothing was written. */
  | { kind: 'changed' }

/** One enrolment, by its ID in Žádosti. */
export type Enrolment = Applicant & { requestId: string }

export type EnrolmentStore = {
  /**
   * Writes the applicant to the roster once: as a new person when `personId` is `null`, or to the one
   * chosen, who comes back to the newsroom when outside it and gets the roles and the address they do
   * not have. Nothing is ever taken from them, and their name stays.
   *
   * @param input.seenPersonIds The candidates the editor chose among.
   */
  accept(
    input: Change &
      Enrolment & { personId: string | null; roleIds: string[]; seenPersonIds: readonly string[] },
  ): Promise<AcceptOutcome>
  /** The roles, whom the applicant may already be, and what the enrolment wrote if it was accepted. */
  lookUp(enrolment: Enrolment): Promise<{
    candidates: EnrolmentCandidate[]
    earlier: EarlierWrite | null
    roles: RosterRole[]
  }>
}

async function findEarlier(
  transaction: Database,
  requestId: string,
  roles: readonly RosterRole[],
): Promise<EarlierWrite | null> {
  let enrolment = await transaction.findOne(rosterEnrolments, { where: { request_id: requestId } })
  if (enrolment === null) return null
  if (enrolment.person_id === null) return { kind: 'erased' }
  let person = await transaction.find(rosterPeople, enrolment.person_id)
  let chosen = await transaction.findMany(rosterEnrolmentRoles, {
    where: { enrolment_id: enrolment.id },
  })
  let chosenIds = new Set(chosen.map((row) => row.role_id))
  return {
    acceptance: {
      name: person!.name,
      outcome: enrolment.outcome,
      roles: roles.filter(({ id }) => chosenIds.has(id)).map(({ name }) => name),
    },
    kind: 'accepted',
  }
}

/** Whether the candidates are the ones the editor saw, in whatever order. */
function areSeen(candidates: readonly EnrolmentCandidate[], seen: readonly string[]): boolean {
  let seenIds = new Set(seen)
  return (
    candidates.length === seenIds.size && candidates.every(({ person }) => seenIds.has(person.id))
  )
}

/**
 * Adds to the person what the acceptance brings, the day they are known to be in the newsroom
 * included, and says whether they came back by it.
 */
async function extendPerson(
  transaction: Database,
  person: RosterPerson,
  {
    at,
    by,
    email,
    people,
    roleIds,
  }: Change & { email: string; people: readonly RosterPerson[]; roleIds: readonly string[] },
): Promise<'member' | 'returned'> {
  let missing = roleIds.filter((id) => !person.roles.some((role) => role.id === id))
  for (let roleId of missing) {
    await transaction.create(rosterPersonRoles, { person_id: person.id, role_id: roleId })
  }
  /* The roster keeps one name with one address once, so an address a namesake has stays theirs. */
  let isNamesakes = findCandidates(people, { email, name: person.name }).some(
    (other) => other.match === 'both' && other.person.id !== person.id,
  )
  let isEmailAdded = !isNamesakes && (await addEmail(transaction, { email, personId: person.id }))

  if (!person.isInNewsroom) {
    let row = await transaction.find(rosterPeople, person.id)
    await changeState(transaction, row!, { at, by, isInNewsroom: true, today: day(at) })
    return 'returned'
  }
  let isExtended = missing.length > 0 || isEmailAdded
  await transaction.update(rosterPeople, person.id, {
    ...(isExtended ? changeColumns({ at, by }) : {}),
    confirmed_on: day(at).toString(),
  })
  return 'member'
}

/** The enrolments accepted in Žádosti, as the roster takes them. */
export function createEnrolmentStore(database: Database): EnrolmentStore {
  let write = <T>(run: (transaction: Database) => Promise<T>): Promise<T> =>
    oneAtATime(database, () => database.transaction(run))

  return {
    accept({ at, by, email, name, personId, requestId, roleIds, seenPersonIds }) {
      return write(async (transaction) => {
        let roles = (await readRoles(transaction)).map(toRole)
        let earlier = await findEarlier(transaction, requestId, roles)
        if (earlier?.kind === 'erased') return earlier
        if (earlier !== null) return { ...earlier, isRepeated: true }

        let people = await readPeople(transaction)
        let candidates = findCandidates(people, { email, name })
        let chosen = candidates.find(({ person }) => person.id === personId)?.person ?? null
        let hasRole = roleIds.length > 0 || (chosen !== null && chosen.roles.length > 0)
        if (
          !areSeen(candidates, seenPersonIds) ||
          !roleIds.every((id) => roles.some((role) => role.id === id)) ||
          (personId !== null && chosen === null) ||
          (personId === null && candidates.some(({ match }) => match === 'both')) ||
          !hasRole
        ) {
          return { kind: 'changed' }
        }

        let outcome: Acceptance['outcome'] =
          chosen === null
            ? 'new'
            : await extendPerson(transaction, chosen, { at, by, email, people, roleIds })
        let reachedId =
          chosen?.id ??
          (await insertPerson(transaction, {
            at,
            by,
            emails: [email],
            isInNewsroom: true,
            joinedOn: day(at).toString(),
            name,
            roleIds,
          }))

        let id = newRowId()
        await transaction.create(rosterEnrolments, {
          accepted_at: stamp(at),
          id,
          outcome,
          person_id: reachedId,
          request_id: requestId,
        })
        for (let roleId of roleIds) {
          await transaction.create(rosterEnrolmentRoles, { enrolment_id: id, role_id: roleId })
        }
        return {
          acceptance: {
            name: chosen?.name ?? name,
            outcome,
            roles: roles.filter((role) => roleIds.includes(role.id)).map((role) => role.name),
          },
          isRepeated: false,
          kind: 'accepted',
        }
      })
    },

    /* In the queue of the writes, so that an acceptance received before the question is not
       answered as missing. */
    lookUp({ email, name, requestId }) {
      return write(async (transaction) => {
        let roles = (await readRoles(transaction)).map(toRole)
        return {
          candidates: findCandidates(await readPeople(transaction), { email, name }),
          earlier: await findEarlier(transaction, requestId, roles),
          roles,
        }
      })
    },
  }
}
