import { html } from 'remix/html-template'

import type {
  FakeRequestStatus,
  FakeRequestStatusMode,
} from './accounts/fake-request-status.server.ts'
import { choiceList } from '@vednemesicnik/server-kit/fake-controls.server.ts'
import { CONTROLS_PATH } from './fake-controls.server.ts'

/*
 * Žádosti on the fake app's controls: what it says of a request for an account, and whom the app
 * asked about.
 */

const REQUEST_MODES: readonly { key: FakeRequestStatusMode; label: string }[] = [
  { key: 'none', label: 'No request waits' },
  { key: 'pending', label: 'A request waits, since the day below' },
  { key: 'silent', label: 'Does not answer' },
]

export function accountsSection(zadosti: FakeRequestStatus) {
  return html`<section>
    <h2>Žádosti</h2>
    <p>
      What Žádosti says when a guest's page asks whether a request for an account waits. Without an
      answer the page waits half a second and draws the nudge, and the app does not ask again for a
      minute; a switch here ends that minute.
    </p>
    <ul>
      ${choiceList(`${CONTROLS_PATH}/zadosti`, 'mode', REQUEST_MODES, zadosti.mode)}
    </ul>
    <form method="post" action="${CONTROLS_PATH}/zadosti">
      <input type="hidden" name="mode" value="pending" />
      <label
        >Waits since <input type="date" name="since" value="${zadosti.since}" required
      /></label>
      <button type="submit">Set</button>
    </form>
    <h3>Asked about</h3>
    ${
      zadosti.asked.length === 0
        ? html`<p>Nobody yet.</p>`
        : html`<ol>
            ${zadosti.asked.map((email) => html`<li><code>${email}</code></li>`)}
          </ol>`
    }
  </section>`
}

/** Switches the fake Žádosti by the controls' form. */
export async function changeAccounts(request: Request, zadosti: FakeRequestStatus): Promise<void> {
  let form = await request.formData()
  let mode = REQUEST_MODES.find((candidate) => candidate.key === form.get('mode'))
  let since = form.get('since')
  if (mode === undefined) return
  zadosti.setMode(mode.key, typeof since === 'string' && since !== '' ? since : undefined)
}
