import {
  checkAddress,
  MEMBERSHIP_UNAVAILABLE_MESSAGE,
  unknownGroupMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

import { canHaveNoGroup, type RequestKind } from '../../../domain/request-kinds.ts'
import { groupMissingMessage } from './settings-words.ts'

export type GroupCheck =
  | { group: string | null; ok: true }
  | { message: string; ok: false; value: string }

/**
 * Checks the group sent for a kind (`20w`): empty only where the kind may have none, else an
 * address on the domain that the membership service knows. The service is asked on every save,
 * also when the group stays, so a group missing from its `allowedGroups` shows here and not as a
 * queue nobody sees.
 *
 * @param input.actor Who asks the service: whether they are a member does not matter, only that the
 *   service knows the group.
 */
export async function checkGroup(
  value: string,
  kind: RequestKind,
  input: { actor: string; answers: GroupAnswers; domain: string },
): Promise<GroupCheck> {
  if (value.trim() === '') {
    return canHaveNoGroup(kind)
      ? { group: null, ok: true }
      : { message: groupMissingMessage(kind), ok: false, value: '' }
  }

  let address = checkAddress(value, input.domain)
  if (!address.ok) return { message: address.message, ok: false, value: value.trim() }

  let answer = await input.answers.ask(input.actor, address.email, { retry: true })
  if (answer.status === 'unknown-group') {
    return { message: unknownGroupMessage(address.email), ok: false, value: address.email }
  }
  if (answer.status === 'unavailable') {
    return { message: MEMBERSHIP_UNAVAILABLE_MESSAGE, ok: false, value: address.email }
  }
  return { group: address.email, ok: true }
}
