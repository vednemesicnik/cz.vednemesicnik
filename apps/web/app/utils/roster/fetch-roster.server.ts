import { signGasRequest } from '~/utils/sign-gas-request.server'

import { type Roster, rosterSchema } from './roster-schema'

const TIMEOUT_MS = 10_000

type RosterSource = {
  /** Publikace's base URL. */
  url: string
  secret: string
}

/**
 * Asks Publikace who is on the newsroom's roster, with the signed envelope its
 * API reads from another app's server.
 *
 * @param source - Where Publikace is and the secret it knows the web by.
 * @returns The validated roster.
 * @throws When Publikace does not answer in time, refuses, or answers
 *   something else than a roster. The message carries no name from the answer.
 */
export const fetchRoster = async ({
  url,
  secret,
}: RosterSource): Promise<Roster> => {
  const response = await fetch(new URL('/api/v1/web/roster', url), {
    body: JSON.stringify(signGasRequest(secret, {})),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })

  if (!response.ok) {
    throw new Error(`Publikace refused the roster: ${response.status}`)
  }

  const result = rosterSchema.safeParse(await response.json())

  if (!result.success) {
    const paths = result.error.issues.map(
      (issue) => `${issue.path.join('.')} ${issue.code}`,
    )
    throw new Error(`Publikace answered no roster: ${paths.join(', ')}`)
  }

  return result.data
}
