import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

import type { AccessDirectory } from '../data/access.server.ts'
import { isOnDomain, normalizeEmail } from '../domain/access.ts'

/**
 * Whether an address is an editor-in-chief, for a question another app asks about it (Portál's
 * source call), with no sign-in and no Google profile behind it: `unknown` when the membership
 * service did not answer.
 */
export type EditorStanding = 'editor' | 'not-editor' | 'unknown'

export type EditorStandingCheck = (email: string) => Promise<EditorStanding>

/**
 * The editor half of `decideAccess` (`14a`): an address on the domain named in Přístup is an
 * editor-in-chief without asking anything, and otherwise a member of any listed group is, asked
 * for every group at once. A group the service does not know is a "no" here, while a sign-in
 * refuses it as a "don't know": nothing is let in on either.
 *
 * `answers` keeps each group's answer in the process, ten minutes as Publikace trusts one at
 * sign-in and a "don't know" for one, bounded and shared between concurrent questions, so a
 * caller asking about many addresses cannot ask the service without end.
 */
export function createEditorStanding(options: {
  answers: GroupAnswers
  directory: AccessDirectory
  /** Without the `@`. Empty makes nobody an editor-in-chief. */
  domain: string
}): EditorStandingCheck {
  return async (address) => {
    let email = normalizeEmail(address)
    if (!isOnDomain(email, options.domain)) return 'not-editor'
    if ((await options.directory.findAccount(email)) !== null) return 'editor'

    let groups = await options.directory.listGroups()
    let answers = await Promise.all(groups.map((group) => options.answers.ask(email, group.email)))
    if (answers.some((answer) => answer.status === 'member')) return 'editor'
    return answers.some((answer) => answer.status === 'unavailable') ? 'unknown' : 'not-editor'
  }
}
