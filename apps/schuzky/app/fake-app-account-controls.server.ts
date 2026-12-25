import { html } from 'remix/html-template'

import {
  ANOTHER_ACCOUNT,
  type FakeConsent,
  type FakeConsentMode,
} from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'
import { choiceList, CONTROLS_PATH } from './fake-controls.server.ts'

/*
 * The app's own Google account on the fake app's controls: what the consent comes back with, and
 * Google no longer accepting the token.
 */

const MODES: readonly { key: FakeConsentMode; label: string }[] = [
  { key: 'right-account', label: 'The expected account, with every permission' },
  { key: 'another-account', label: `Another account (${ANOTHER_ACCOUNT})` },
  { key: 'missing-permission', label: 'The expected account without one permission' },
  { key: 'cancelled', label: 'The consent is cancelled' },
  { key: 'fails', label: 'Google fails (the return does not finish)' },
]

export function appAccountSection(consent: FakeConsent) {
  return html`<section>
    <h2>The app's account</h2>
    <p>
      What <em>Připojit účet</em> in Settings comes back with next. The directory below is a fake
      that needs no token, so the button below also uses the account once: a connected one turns
      <em>Odpojeno</em>, and connecting it again mends it.
    </p>
    <ul>
      ${choiceList(`${CONTROLS_PATH}/account`, 'mode', MODES, consent.mode)}
    </ul>
    <form method="post" action="${CONTROLS_PATH}/account/revoke">
      <button type="submit">Google stops accepting the token</button>
    </form>
  </section>`
}

/**
 * Does what the form of `appAccountSection` at that path asks; `false` for a path it has not.
 *
 * @param useAccount Has the app ask Google for an access token.
 */
export async function changeAppAccount(
  pathname: string,
  request: Request,
  consent: FakeConsent,
  useAccount: () => Promise<void>,
): Promise<boolean> {
  if (pathname === `${CONTROLS_PATH}/account/revoke`) {
    consent.revokeTokens()
    await useAccount()
    return true
  }
  if (pathname !== `${CONTROLS_PATH}/account`) return false
  let key = (await request.formData()).get('mode')
  let mode = MODES.find((candidate) => candidate.key === key)
  if (mode !== undefined) consent.setMode(mode.key)
  return true
}
