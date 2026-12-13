import type { MeetingState } from './meeting-state.ts'

/**
 * Whether a meeting's page has a place for the nudge to ask for an account and for the state of
 * the request (`13b`, `13d`, `13h`, `14e`), which is also whether Účty is asked at all, so that no
 * address leaves for an answer nobody would see. A nudge put away keeps the place: a request that
 * waits shows there all the same.
 *
 * Only a guest's page has it, whose address the personal link proves. A visitor of the open link
 * has only typed theirs, and an answer about it would tell anybody whose request waits. Whoever
 * has an account on the domain needs none, on a personal link too.
 */
export function hasAccountPrompt({
  invitee,
  state,
  viewer,
}: {
  invitee: { kind: 'domain' | 'guest' }
  state: MeetingState
  viewer: 'domain' | 'guest' | 'visitor'
}): boolean {
  if (viewer !== 'guest' || invitee.kind !== 'guest') return false
  return state === 'voting' || state === 'pick' || state === 'confirmed'
}
