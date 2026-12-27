import { redirect } from 'remix/response/redirect'

import { flashToast } from '../page-toast.server.ts'
import { formText, roleLost, rowIdParam } from '../settings-change.server.ts'
import { administratorAddedMessage, checkAddress, duplicateMessage } from './access-address.ts'
import { isRemovable } from './administrator-rows.ts'
import type { AdministratorStore } from './administrators.server.ts'

/*
 * What an app's three actions on its administrators do after its own access check. The routes, who
 * may take them and the page they draw stay in each app.
 */

/* The session and the parsed form are read back by their keys from any context, whatever its params. */
type ChangeContext = { get(key: unknown): unknown }

/** Where a change leads. */
type Ways = {
  /** The app's home, for a sender who no longer administers. */
  home: string
  settings: string
}

/** What the add form was sent with, and why it was refused, for the page drawn again. */
export type RefusedAdministrator = { error: string; value: string }

export type AddAdministratorOptions = Ways & {
  administrators: Pick<AdministratorStore, 'add'>
  at: Temporal.Instant
  /** The address of the person who adds them. */
  by: string
  /** Without the `@`. */
  domain: string
}

/**
 * _Přidat_ under _Správci_: the account in the form's `email` becomes an administrator. A refused
 * address comes back as the form to draw again.
 */
export async function addAdministrator(
  context: ChangeContext,
  { administrators, at, by, domain, home, settings }: AddAdministratorOptions,
): Promise<RefusedAdministrator | Response> {
  let value = formText(context, 'email')
  let address = checkAddress(value, domain)
  if (!address.ok) return { error: address.message, value }

  let result = await administrators.add(by, address.email, at)
  if (!result.ok) {
    if (result.reason === 'not-admin') return roleLost(context, home)
    return { error: duplicateMessage('account', address.email), value }
  }
  flashToast(context, { message: administratorAddedMessage(address.email), tone: 'neutral' })
  return redirect(settings, 303)
}

export type AskedAdministratorOptions<Listed> = {
  administrators: { list(): Promise<readonly Listed[]> }
  /** The row's ID, as the address has it. */
  id: string | undefined
  /** The address of the person who asks. */
  self: string
}

/**
 * The administrator the question before a removal is about, or `null` for one whose row offers no
 * removal and for an ID no row has: their address only leads back.
 */
export async function askedAdministrator<Listed extends { email: string; id: string }>({
  administrators,
  id,
  self,
}: AskedAdministratorOptions<Listed>): Promise<Listed | null> {
  let listed = await administrators.list()
  let asked = listed.find((administrator) => administrator.id === id)
  return asked !== undefined && isRemovable(asked, listed, self) ? asked : null
}

export type RemoveAdministratorOptions = Ways & {
  administrators: Pick<AdministratorStore, 'remove'>
  /** The address of the person who removes them. */
  by: string
  /** The row's ID, as the address has it. */
  id: string | undefined
}

/** The question's _Odebrat správce_: the account no longer administers, from its next request. */
export async function removeAdministrator(
  context: ChangeContext,
  { administrators, by, home, id, settings }: RemoveAdministratorOptions,
): Promise<Response> {
  let rowId = rowIdParam(id)
  if (rowId !== null) {
    let result = await administrators.remove(by, rowId)
    if (!result.ok && result.reason === 'not-admin') return roleLost(context, home)
    // One's own row and the last one's offer no removal, so their refusal says nothing.
  }
  return redirect(settings, 303)
}
