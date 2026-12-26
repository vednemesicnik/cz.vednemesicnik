import {
  checkAddress,
  MEMBERSHIP_UNAVAILABLE_MESSAGE,
  unknownGroupMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

import type { Board, BoardClash, BoardDraft } from '../../../data/boards.server.ts'
import { hasKeyCharacters, KEY_MAX_LENGTH } from '../../../domain/public/board-key.ts'
import { NAME_MAX_LENGTH } from '../../../domain/public/board-name.ts'
import {
  CLASH_MESSAGES,
  KEY_BAD_CHARACTERS,
  KEY_MISSING,
  KEY_TOO_LONG,
  NAME_MISSING,
  NAME_TOO_LONG,
} from '../board-words.ts'

/** What the board's dialog was sent with, as it is drawn again. */
export type BoardValues = { groupEmail: string; key: string; name: string }

/** Why a field was refused, by field. */
export type BoardErrors = { group?: string; key?: string; name?: string }

export type BoardCheck =
  | { draft: BoardDraft; ok: true }
  | { errors: BoardErrors; ok: false; values: BoardValues }

function nameError(name: string, open: readonly Board[]): string | undefined {
  if (name === '') return NAME_MISSING
  if ([...name].length > NAME_MAX_LENGTH) return NAME_TOO_LONG
  if (open.some((board) => board.name === name)) return CLASH_MESSAGES['duplicate-name'](name)
  return undefined
}

function keyError(key: string, others: readonly Board[]): string | undefined {
  if (key === '') return KEY_MISSING
  if (!hasKeyCharacters(key)) return KEY_BAD_CHARACTERS
  if (key.length > KEY_MAX_LENGTH) return KEY_TOO_LONG
  let holder = others.find((board) => board.key === key)
  return holder === undefined ? undefined : CLASH_MESSAGES['duplicate-key'](holder.name)
}

/**
 * Checks what an administrator sent for a board (`20b`, `20c`): a name no open board has; for a
 * new board a key that nothing, a closed board included, has had; and a group on the domain, which
 * no open board has and the membership service knows. The service is asked on every save, also
 * when the group stays, so a group missing from its `allowedGroups` shows here and not as a board
 * nobody sees.
 *
 * @param input.actor Who asks the service: whether they are a member does not matter, only that the
 *   service knows the group.
 * @param input.editedKey The key of the board edited, which stays whatever the form says.
 * @param input.others The other boards, which the values must not repeat.
 */
export async function checkBoard(
  values: BoardValues,
  input: {
    actor: string
    answers: GroupAnswers
    domain: string
    editedKey?: string
    others: readonly Board[]
  },
): Promise<BoardCheck> {
  let { editedKey, others } = input
  let open = others.filter((board) => board.closedAt === null)
  let name = values.name.trim()
  let key = editedKey ?? values.key.trim()
  let errors: BoardErrors = {
    key: editedKey === undefined ? keyError(key, others) : undefined,
    name: nameError(name, open),
  }

  let address = checkAddress(values.groupEmail, input.domain)
  let groupEmail = address.ok ? address.email : values.groupEmail.trim()
  if (!address.ok) errors.group = address.message
  else {
    let holder = open.find((board) => board.groupEmail === groupEmail)
    if (holder !== undefined) errors.group = CLASH_MESSAGES['duplicate-group'](holder.name)
  }

  let isRefused = () => Object.values(errors).some((error) => error !== undefined)

  /* Asked only once everything else holds, so a refused name costs no call to the service. */
  if (!isRefused()) {
    let answer = await input.answers.ask(input.actor, groupEmail, { retry: true })
    if (answer.status === 'unknown-group') errors.group = unknownGroupMessage(groupEmail)
    if (answer.status === 'unavailable') errors.group = MEMBERSHIP_UNAVAILABLE_MESSAGE
  }

  if (isRefused()) return { errors, ok: false, values: { groupEmail, key, name } }
  return { draft: { groupEmail, key, name }, ok: true }
}

/**
 * The field's error when the store refused a value another administrator took between the check
 * and the save.
 *
 * @param others The other boards as they stand now.
 */
export function clashErrors(
  others: readonly Board[],
  draft: BoardDraft,
  reason: BoardClash,
): BoardErrors {
  let message = CLASH_MESSAGES[reason]
  if (reason === 'duplicate-name') return { name: message(draft.name) }
  if (reason === 'duplicate-key') {
    let holder = others.find((board) => board.key === draft.key)
    return { key: message(holder?.name ?? draft.key) }
  }
  let holder = others.find(
    (board) => board.closedAt === null && board.groupEmail === draft.groupEmail,
  )
  return { group: message(holder?.name ?? draft.groupEmail) }
}
