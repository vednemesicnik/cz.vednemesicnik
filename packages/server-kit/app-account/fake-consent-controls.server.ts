import { html } from 'remix/html-template'

import { choiceList } from '../fake-controls.server.ts'
import { ANOTHER_ACCOUNT, type FakeConsent, type FakeConsentMode } from './fake-consent.server.ts'

/*
 * The app's own Google account on a fake app's controls: what the consent comes back with, and
 * Google no longer accepting the token.
 */

const MODES: readonly { key: FakeConsentMode; label: string }[] = [
  { key: 'right-account', label: 'The expected account, with every permission' },
  { key: 'another-account', label: `Another account (${ANOTHER_ACCOUNT})` },
  { key: 'missing-permission', label: 'The expected account without one permission' },
  { key: 'cancelled', label: 'The consent is cancelled' },
  { key: 'fails', label: 'Google fails (the return does not finish)' },
]

/** @param controlsPath The page of controls; the section's forms post under it. */
export function appAccountSection(controlsPath: string, consent: FakeConsent) {
  return html`<section>
    <h2>The app's account</h2>
    <p>
      What <em>Připojit účet</em> in Settings comes back with next. The button below also uses the
      account once: a connected one turns <em>Odpojeno</em>, and connecting it again mends it.
    </p>
    <ul>
      ${choiceList(`${controlsPath}/account`, 'mode', MODES, consent.mode)}
    </ul>
    <form method="post" action="${controlsPath}/account/revoke">
      <button type="submit">Google stops accepting the token</button>
    </form>
  </section>`
}

/**
 * Does what the form of `appAccountSection` at the request's path asks; `false` for a path it has
 * not.
 *
 * @param useAccount Has the app ask Google for an access token.
 */
export async function changeAppAccount(
  controlsPath: string,
  request: Request,
  consent: FakeConsent,
  useAccount: () => Promise<void>,
): Promise<boolean> {
  let { pathname } = new URL(request.url)
  if (pathname === `${controlsPath}/account/revoke`) {
    consent.revokeTokens()
    await useAccount()
    return true
  }
  if (pathname !== `${controlsPath}/account`) return false
  let key = (await request.formData()).get('mode')
  let mode = MODES.find((candidate) => candidate.key === key)
  if (mode !== undefined) consent.setMode(mode.key)
  return true
}
