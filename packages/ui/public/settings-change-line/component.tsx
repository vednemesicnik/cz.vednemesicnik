import type { Handle } from 'remix/component'

import { EmailAddress } from '../email-address/component.tsx'
import { keepOneLetterWords } from '../typography.ts'

/** What a field is called in a sentence, in the nominative, with the gender its verb takes. */
export type SettingsField = {
  gender: 'feminine' | 'masculine' | 'neuter' | 'plural'
  /** The field holds an e-mail address, which a line breaks at its `@`. */
  isAddress?: boolean
  /**
   * A text too long for a line, so the line only names it. The page closes the former one under
   * `FORMER_TEXT_LABEL`.
   */
  isLongText?: boolean
  noun: string
}

export type SettingsChangeLineProps = {
  field: SettingsField
  /** `null` for a field with nothing in it, as `oldValue` is; never both. */
  newValue: string | null
  oldValue: string | null
}

const VERBS = {
  feminine: { changed: 'Změněna', removed: 'Odebrána', set: 'Nastavena' },
  masculine: { changed: 'Změněn', removed: 'Odebrán', set: 'Nastaven' },
  neuter: { changed: 'Změněno', removed: 'Odebráno', set: 'Nastaveno' },
  plural: { changed: 'Změněny', removed: 'Odebrány', set: 'Nastaveny' },
}

/**
 * What one change of Settings did: _Změněn bankovní účet: stará → nová_. The values stand exactly
 * as they were stored.
 */
export function SettingsChangeLine(handle: Handle<SettingsChangeLineProps>) {
  return () => {
    let { field, newValue, oldValue } = handle.props
    let verbs = VERBS[field.gender]
    let verb = oldValue === null ? verbs.set : newValue === null ? verbs.removed : verbs.changed
    if (field.isLongText === true) return `${verb} ${keepOneLetterWords(field.noun)}`
    let shown = (value: string | null) =>
      value !== null && field.isAddress === true ? <EmailAddress email={value} /> : value
    return (
      <>
        {`${verb} ${keepOneLetterWords(field.noun)}: `}
        {shown(oldValue)}
        {oldValue === null || newValue === null ? null : ' → '}
        {shown(newValue)}
      </>
    )
  }
}
