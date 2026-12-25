import { html } from 'remix/html-template'

import { choiceList } from '@vednemesicnik/server-kit/fake-controls.server.ts'
import { CONTROLS_PATH } from './fake-controls.server.ts'
import type { FakeNotices, FakeNoticesMode } from './mail/fake-notices.server.ts'

/*
 * The mail service of `schuzky@` on the fake app's controls: what it took, each e-mail opened as
 * a mail client gets it, and the switch that makes it fail.
 */

const MAIL_MODES: readonly { key: FakeNoticesMode; label: string }[] = [
  { key: 'answers', label: 'Takes every e-mail into the outbox' },
  { key: 'fails', label: 'Fails every e-mail' },
]

export function mailSection(notices: FakeNotices) {
  let sent = notices.messages
    .map((message, index) => {
      let notice = notices.outbox[index]
      return html`<tr>
        <td>${notice?.kind}</td>
        <td><a href="${CONTROLS_PATH}/mail/${index}">${message.subject}</a></td>
        <td>${message.name}</td>
        <td><code>${message.to}</code></td>
        <td>${message.replyTo === undefined ? '' : html`<code>${message.replyTo}</code>`}</td>
        <td><code>${notice?.link}</code></td>
      </tr>`
    })
    .reverse()
  return html`<section>
    <h2>Mail</h2>
    <p>
      The mail service of <code>schuzky@</code>; nothing leaves the process. Each subject opens the
      e-mail's HTML as a mail client gets it.
    </p>
    <ul>
      ${choiceList(`${CONTROLS_PATH}/mail`, 'mode', MAIL_MODES, notices.mode)}
    </ul>
    <h3>Outbox, newest first</h3>
    ${
      sent.length === 0
        ? html`<p>Nothing sent yet.</p>`
        : html`<table>
            <thead>
              <tr>
                <th>Kind</th>
                <th>Subject</th>
                <th>From</th>
                <th>To</th>
                <th>Reply-To</th>
                <th>Link</th>
              </tr>
            </thead>
            <tbody>
              ${sent}
            </tbody>
          </table>`
    }
  </section>`
}

/** Switches the fake mail service by the controls' form. */
export async function changeMail(request: Request, notices: FakeNotices): Promise<void> {
  let chosen = (await request.formData()).get('mode')
  let mode = MAIL_MODES.find((candidate) => candidate.key === chosen)
  if (mode !== undefined) notices.setMode(mode.key)
}

/** One e-mail of the outbox, `/_fake/mail/{n}`. */
export function shownMail(pathname: string, notices: FakeNotices): Response {
  let index = /^\/(\d+)$/.exec(pathname.slice(`${CONTROLS_PATH}/mail`.length))?.[1]
  let message = index === undefined ? undefined : notices.messages[Number(index)]
  if (message === undefined) return new Response('Not Found', { status: 404 })
  return new Response(message.htmlBody, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}
