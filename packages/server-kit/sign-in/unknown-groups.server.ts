import type { MembershipCheck } from './group-membership.server.ts'

/**
 * Answers a Settings page that asks, once it stands, which of its groups the membership service does
 * not know: `{ unknownGroups }`, their addresses, as the island `UnknownGroupsCheck` of `packages/ui`
 * reads them. A service that does not answer says nothing about a group, so that one is left out.
 *
 * The service is asked itself, never through kept answers: nobody waits for it, and a group it
 * knows again loses its note on the next load.
 *
 * @param email Who is asked about. Whether they are a member does not matter.
 */
export async function answerUnknownGroups(
  check: MembershipCheck,
  email: string,
  groups: readonly string[],
): Promise<Response> {
  let addresses = [...new Set(groups)]
  let answers = await Promise.all(addresses.map((group) => check(email, group)))
  let unknownGroups = addresses.filter((_, index) => answers[index]?.status === 'unknown-group')
  return Response.json({ unknownGroups }, { headers: { 'Cache-Control': 'no-store' } })
}
