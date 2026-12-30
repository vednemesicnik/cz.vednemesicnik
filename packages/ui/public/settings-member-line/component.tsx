import type { Handle } from 'remix/component'

import { EmailAddress } from '../email-address/component.tsx'
import { keepOneLetterWords } from '../typography.ts'

/** What the list holds, one of them in the nominative, with the gender its verb takes. */
export type SettingsMember = { gender: 'feminine' | 'masculine'; noun: string }

export type SettingsMemberLineProps = {
  member: SettingsMember
  /** The address added; `null` for one taken off, and one of the two always is. */
  newValue: string | null
  oldValue: string | null
}

const VERBS = {
  feminine: { added: 'Přidána', removed: 'Odebrána' },
  masculine: { added: 'Přidán', removed: 'Odebrán' },
}

/**
 * One address put on a list of Settings or taken off it: _Přidána skupina ‹adresa›_, _Odebrán
 * správce ‹adresa›_.
 */
export function SettingsMemberLine(handle: Handle<SettingsMemberLineProps>) {
  return () => {
    let { member, newValue, oldValue } = handle.props
    let verbs = VERBS[member.gender]
    let verb = newValue === null ? verbs.removed : verbs.added
    return (
      <>
        {`${verb} ${keepOneLetterWords(member.noun)} `}
        <EmailAddress email={newValue ?? oldValue ?? ''} />
      </>
    )
  }
}
