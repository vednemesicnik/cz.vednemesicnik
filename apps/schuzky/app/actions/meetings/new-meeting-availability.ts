import { createAction } from 'remix/router'

import { durationOf, readMeetingForm } from '../../domain/meeting-form.ts'
import { isOnDomainOf, MAX_INVITEES, normalizeAddress } from '../../domain/public/invitees.ts'
import { now } from '../../domain/time.ts'
import { requireUserInBackground } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import type { AvailabilityAt } from './date-availability.ts'
import { requireOrganiser } from './require-organiser.ts'

/**
 * Who is free at the dates of _Nová schůzka_ (`12a`), before the meeting exists. The addresses
 * come in the body, a group's members among them, so nothing is expanded here: those past the
 * limit of a meeting and those off the domain are only counted.
 */
export function createNewAvailabilityAction({
  availabilityAt,
  domain,
}: {
  availabilityAt: AvailabilityAt
  /** Without the `@`. */
  domain: string
}) {
  return createAction(routes.meetings.newAvailability, {
    middleware: [requireOrganiser(requireUserInBackground())],
    handler(context) {
      let values = readMeetingForm(context.get(FormData))
      let invited = new Set([
        context.auth.identity.email,
        ...values.invitees.map(normalizeAddress).filter((email) => email !== ''),
      ])
      let members = [...invited]
        .slice(0, MAX_INVITEES)
        .filter((email) => isOnDomainOf(email, domain))
      return availabilityAt({
        at: now(),
        durationMinutes: durationOf(values),
        members,
        others: invited.size - members.length,
        rows: values.slots,
      })
    },
  })
}
