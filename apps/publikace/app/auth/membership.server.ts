import type { Database } from 'remix/data-table'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
import {
  createGroupAnswers,
  type GroupAnswers,
} from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import {
  createMembershipCheck,
  type MembershipCheck,
  membershipUnavailable,
  rememberGroupNames,
} from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import { createAccessDirectory } from '../data/access.server.ts'
import { type Environment, groupMembershipEndpoint } from './environment.server.ts'

/** What asking about a group needs. */
export type MembershipDependencies = {
  /** Asks about a group. Defaults to the configured service. */
  checkMembership?: MembershipCheck
  database: Database
  environment: Environment
  reportError?: ReportError
}

function defaultMembershipCheck(
  environment: Environment,
  reportError: ReportError,
): MembershipCheck {
  let endpoint = groupMembershipEndpoint(environment)
  return endpoint === null
    ? membershipUnavailable
    : createMembershipCheck(endpoint, { reportError })
}

/** The membership service as Publikace asks it, a listed group's name recorded as it answers. */
export function createRecordingCheck(dependencies: MembershipDependencies): MembershipCheck {
  let reportError = dependencies.reportError ?? ignoreErrors
  return rememberGroupNames(
    dependencies.checkMembership ?? defaultMembershipCheck(dependencies.environment, reportError),
    createAccessDirectory(dependencies.database).recordGroupName,
    reportError,
  )
}

/**
 * The service's answers for what Portál asks, one store for both roles, so a person asked about
 * twice is asked once. Both roles read an unknown group as a no, so it is kept as one, for as long
 * as the sign-in keeps it.
 */
export function createPortalAnswers(dependencies: MembershipDependencies): GroupAnswers {
  let check = createRecordingCheck(dependencies)
  return createGroupAnswers(async (email, group) => {
    let answer = await check(email, group)
    return answer.status === 'unknown-group' ? { groupName: null, status: 'not-member' } : answer
  })
}
