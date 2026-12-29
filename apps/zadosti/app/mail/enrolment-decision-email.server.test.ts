import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { emailCard } from '@vednemesicnik/server-kit/mail/body.server.ts'
import { describe, it } from 'remix/test'

import { enrolmentDecisionEmail } from './enrolment-decision-email.server.ts'

const AT = Temporal.Instant.from('2026-12-22T13:05:00Z')
const BASE = { at: AT, by: 'Eva Králová', mailedAt: null }
const REPLY_TO = 'redakce@vednemesicnik.test'

function accepted(roles: string[]) {
  return enrolmentDecisionEmail({
    replyTo: REPLY_TO,
    request: {
      contactEmail: 'jan.kovar@external.test',
      decision: { ...BASE, kind: 'done' },
      rowid: 4,
    },
    roles,
  })
}

describe('the e-mails about an enrolment’s decision', () => {
  it('says in which roles somebody was accepted and when their name is on the web', () => {
    let message = accepted(['Redaktorka/redaktor', 'Korektorka/korektor'])
    let html = message.htmlBody.replaceAll('\u00a0', ' ')

    assert.equal(message.to, 'jan.kovar@external.test')
    assert.equal(message.replyTo, REPLY_TO)
    assert.equal(message.subject, 'Vaše přihláška do redakce')
    assert.equal(message.idempotencyKey, 'zadosti-done:4:2026-12-22T13:05:00.000Z')
    assert.match(html, /přijali jsme vás do redakce Vedneměsíčníku\. Těšíme se na spolupráci\./)
    assert.match(html, /Role vybrané při přijetí: Redaktorka\/redaktor, Korektorka\/korektor/)
    assert.match(html, /Do hodiny bude vaše jméno na webu u každé z těchto rolí\./)
    assert.match(html, /Máte dotaz\? Odpovězte na tento e-mail\./)
  })

  it('says nothing of roles or the web where none was chosen', () => {
    assert.doesNotMatch(accepted([]).htmlBody, /Role vybrané|na webu/)
  })

  it('sets the reason of a refusal in the shared card, escaped, under the same subject', () => {
    let message = enrolmentDecisionEmail({
      replyTo: REPLY_TO,
      request: {
        contactEmail: 'jan.kovar@external.test',
        decision: { ...BASE, kind: 'declined', reason: 'Je nás <b>dost</b>.\nZkuste září.' },
        rowid: 4,
      },
      roles: [],
    })

    assert.equal(message.subject, 'Vaše přihláška do redakce')
    assert.match(message.htmlBody, /jsme vás nepřijali\./)
    assert.ok(
      message.htmlBody.includes(emailCard(['Je nás &lt;b&gt;dost&lt;/b&gt;.<br>Zkuste září.'])),
    )
    assert.match(message.htmlBody, /Děkujeme za váš zájem\./)
  })
})
