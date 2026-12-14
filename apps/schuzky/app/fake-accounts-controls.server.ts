import { html } from 'remix/html-template'

import type {
  FakeRequestStatus,
  FakeRequestStatusMode,
} from './accounts/fake-request-status.server.ts'
import { choiceList, CONTROLS_PATH } from './fake-controls.server.ts'

/*
 * Účty on the fake app's controls: what it says of a request for an account, and whom the app
 * asked about.
 */

const REQUEST_MODES: readonly { key: FakeRequestStatusMode; label: string }[] = [
  { key: 'none', label: 'No request waits' },
  { key: 'pending', label: 'A request waits, since the day below' },
  { key: 'silent', label: 'Does not answer' },
]

export function accountsSection(ucty: FakeRequestStatus) {
  return html`<section>
    <h2>Účty</h2>
    <p>
      What Účty says when a guest's page asks whether a request for an account waits. Without an
      answer the page waits half a second and draws the nudge, and the app does not ask again for a
      minute; a switch here ends that minute.
    </p>
    <ul>
      ${choiceList(`${CONTROLS_PATH}/ucty`, 'mode', REQUEST_MODES, ucty.mode)}
    </ul>
    <form method="post" action="${CONTROLS_PATH}/ucty">
      <input type="hidden" name="mode" value="pending" />
      <label>Waits since <input type="date" name="since" value="${ucty.since}" required /></label>
      <button type="submit">Set</button>
    </form>
    <h3>Asked about</h3>
    ${
      ucty.asked.length === 0
        ? html`<p>Nobody yet.</p>`
        : html`<ol>
            ${ucty.asked.map((email) => html`<li><code>${email}</code></li>`)}
          </ol>`
    }
  </section>`
}

/** Switches the fake Účty by the controls' form. */
export async function changeAccounts(request: Request, ucty: FakeRequestStatus): Promise<void> {
  let form = await request.formData()
  let mode = REQUEST_MODES.find((candidate) => candidate.key === form.get('mode'))
  let since = form.get('since')
  if (mode === undefined) return
  ucty.setMode(mode.key, typeof since === 'string' && since !== '' ? since : undefined)
}
