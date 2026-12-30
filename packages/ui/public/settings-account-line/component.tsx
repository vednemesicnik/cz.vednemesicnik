import type { Handle } from 'remix/component'

import { EmailAddress } from '../email-address/component.tsx'

export type SettingsAccountLineProps = { email: string }

/** The app's Google account connected in Settings: _Připojen účet ‹adresa›_. */
export function SettingsAccountLine(handle: Handle<SettingsAccountLineProps>) {
  return () => (
    <>
      {'Připojen účet '}
      <EmailAddress email={handle.props.email} />
    </>
  )
}
