import { redirect } from 'remix/response/redirect'

import { flashToast } from './page-toast.server.ts'
import { isRowId } from './row-id.server.ts'

/*
 * What every change in an app's Settings reads of its request, and its answer to a sender who no
 * longer administers. The pages, the routes and what is changed stay in each app.
 */

/** The error toast of a change refused because its sender is no longer an administrator. */
export const ROLE_LOST_MESSAGE = 'Už nemáte oprávnění správce. Změna se neuložila.'

/* The session and the parsed form are read back by their keys from any context, whatever its params. */
type ChangeContext = { get(key: unknown): unknown }

/** A field of the form the `formData()` middleware parsed, or `''` when it is missing or a file. */
export function formText(context: ChangeContext, name: string): string {
  let value = (context.get(FormData) as FormData).get(name)
  return typeof value === 'string' ? value : ''
}

/** A counted row's id from the address, or `null` for anything that cannot be one. */
export function idParam(value: string | undefined): number | null {
  return value !== undefined && /^[1-9][0-9]{0,15}$/.test(value) ? Number(value) : null
}

/**
 * A row's ID from the address, or `null` for anything that cannot be one, which the action answers
 * as it answers an ID no row has.
 */
export function rowIdParam(value: string | undefined): string | null {
  return isRowId(value) ? value : null
}

/**
 * A change refused because its sender is no longer an administrator: Settings is not theirs to
 * see, so they go to the app's home with the error toast.
 *
 * @param home The app's home path.
 */
export function roleLost(context: ChangeContext, home: string): Response {
  flashToast(context, { message: ROLE_LOST_MESSAGE, tone: 'error' })
  return redirect(home, 303)
}
