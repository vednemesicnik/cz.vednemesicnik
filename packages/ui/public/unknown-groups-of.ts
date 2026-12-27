/** The addresses in the answer of the server kit's `answerUnknownGroups()`; none in any other body. */
export function unknownGroupsOf(body: unknown): readonly unknown[] {
  if (typeof body !== 'object' || body === null) return []
  let { unknownGroups } = body as Record<string, unknown>
  return Array.isArray(unknownGroups) ? unknownGroups : []
}
