import type { InvitedPerson } from '../../../domain/public/invitees.ts'

/*
 * Whom _Nová schůzka_ invites, told by the invitee picker to the date rows: two islands of one
 * form that share no component. It is kept by the form element, so neither has to start first, and
 * every change is an event on the form.
 */

export type InvitedPeople = {
  /** Everybody as far as they are known, the organiser among them. */
  people: readonly InvitedPerson[]
  /** `loading` while a chosen group is being listed, `unlisted` when one could not be. */
  status: 'known' | 'loading' | 'unlisted'
}

/** Fired on the form whenever `invitedIn` would answer otherwise. */
export const INVITED_EVENT = 'schuzky:invited'

const invitedByForm = new WeakMap<HTMLFormElement, InvitedPeople>()

/** Who the form invites now; `undefined` until the picker has said so. */
export function invitedIn(form: HTMLFormElement): InvitedPeople | undefined {
  return invitedByForm.get(form)
}

/** Tells the form whom it invites; the same people again are no change. */
export function tellInvited(form: HTMLFormElement, invited: InvitedPeople): void {
  let last = invitedByForm.get(form)
  let emails = (of: InvitedPeople) => of.people.map((person) => person.email).join()
  if (last?.status === invited.status && emails(last) === emails(invited)) return
  invitedByForm.set(form, invited)
  form.dispatchEvent(new Event(INVITED_EVENT))
}
