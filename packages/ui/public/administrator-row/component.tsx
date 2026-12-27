import type { Handle } from 'remix/component'

import { AccessAccountWho } from '../access-account-who/component.tsx'
import { AccessEnd } from '../access-end/component.tsx'
import { AccessRow } from '../access-row/component.tsx'
import { SettingsAction } from '../settings-action/component.tsx'

export type AdministratorRowProps = {
  /**
   * Who added them, by name or else by address; `null` for the first, whom nobody added. Left out
   * by an app that does not store it.
   */
  addedBy?: string | null
  /** The day they were added, as the app writes a date. */
  addedOn: string
  /** The name Google gave; `null` for one who has not signed in. */
  displayName: string | null
  email: string
  /** The row of the person who looks. */
  isSelf: boolean
  /** Where _Odebrat_ asks; without it the row has none, as one's own and the last one's. */
  removeHref?: string
}

/** Since when they may change Settings and who let them, as far as the app stores it. */
function rightText(addedOn: string, addedBy: string | null | undefined): string {
  if (addedBy === null) return 'První správce'
  let since = `Oprávnění uděleno ${addedOn}`
  return addedBy === undefined ? since : `${since} · od účtu ${addedBy}`
}

/**
 * One administrator in the `AccessList` of a Settings: the name over the address and since when
 * they administer.
 */
export function AdministratorRow(handle: Handle<AdministratorRowProps>) {
  return () => {
    let { addedBy, addedOn, displayName, email, isSelf, removeHref } = handle.props

    return (
      <AccessRow>
        <AccessAccountWho email={email} isSelf={isSelf} name={displayName}>
          {rightText(addedOn, addedBy)}
        </AccessAccountWho>
        {removeHref === undefined ? null : (
          <AccessEnd>
            <SettingsAction
              href={removeHref}
              // The colon sets off the name, which stays in the nominative (`p6fpb2oe`).
              thing={`správce: ${displayName ?? email}`}
              tone="danger"
            >
              Odebrat
            </SettingsAction>
          </AccessEnd>
        )}
      </AccessRow>
    )
  }
}
