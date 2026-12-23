import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { ConversationMessage } from '../mail/reply-check.server.ts'
import { type ConversationPage, conversationHtml } from './conversation-html.server.ts'

const MESSAGE: ConversationMessage = {
  body: '<p>Souhlasím</p>',
  from: 'Klára Šimková <klara.simkova@external.test>',
  id: 'm-2',
  plainBody: 'Souhlasím',
  sentAt: Temporal.Instant.from('2026-12-05T08:30:00Z'),
  subject: 'Re: Žádost & dotaz',
  to: 'publikace@vednemesicnik.test',
}

const PAGE: ConversationPage = {
  facts: [{ label: 'Poskytovatel', value: 'Klára <Šimková>' }],
  heading: 'Souhlas – konverzace',
  madeAt: Temporal.Instant.from('2026-06-05T08:05:00Z'),
  messages: [MESSAGE],
  note: null,
}

function page(changes: Partial<ConversationPage> = {}): string {
  return conversationHtml({ ...PAGE, ...changes }) ?? 'too long'
}

/** The text of the page, its lines where a paragraph or a heading ends. */
function lines(html: string): string[] {
  return html
    .replaceAll(/<\/(?:p|h1|div)>|<hr>/g, '\n')
    .replaceAll(/<[^>]*>/g, '')
    .split('\n')
    .filter((line) => line !== '')
}

describe('the page a consent’s PDF is made from', () => {
  it('says who gave it and when it was made, then every message with its head', () => {
    assert.deepEqual(lines(page()), [
      'Souhlas – konverzace',
      'Poskytovatel: Klára &lt;Šimková&gt;',
      'Vygenerováno: 05.06.2026 10:05',
      'Od: Klára Šimková &lt;klara.simkova@external.test&gt;',
      'Komu: publikace@vednemesicnik.test',
      'Datum: 05.12.2026 09:30',
      'Předmět: Re: Žádost &amp; dotaz',
      'Message-ID: m-2',
      'Souhlasím',
    ])
  })

  it('carries the note about a reply a person judged', () => {
    assert.ok(lines(page({ note: 'Posouzeno ručně.' })).includes('Posouzeno ručně.'))
  })

  it('cleans a mail’s HTML', () => {
    let body = '<script>x()</script><p onclick="x()">Souhlasím</p>'
    let html = page({ messages: [{ ...MESSAGE, body }] })
    assert.ok(html.includes('<div><p>Souhlasím</p></div>'))
    assert.ok(!html.includes('x()'))
  })

  it('gives the plain text of a mail whose HTML is too large to read', () => {
    let html = page({ messages: [{ ...MESSAGE, body: '<p>x'.repeat(60_000), plainBody: 'Ano' }] })
    assert.ok(html.includes('<p>Ano</p>'))
    assert.ok(!html.includes('<p>x'))
  })

  it('holds a long conversation of such mails to a size, the later ones in plain text', () => {
    let body = `<p><a href="https://external.test/${'x'.repeat(1900)}">${'<p>x'.repeat(1500)}`
    let messages = Array.from({ length: 20 }, () => ({ ...MESSAGE, body, plainBody: 'Ano' }))
    let html = page({ messages })
    assert.ok(html.length < 9_000_000, `${html.length} characters`)
    assert.ok(html.includes('<p>Ano</p>'))
  })

  it('makes no page of a conversation whose plain text is too long, whole or written out', () => {
    for (let plainBody of ['x'.repeat(8_000_001), "'".repeat(2_000_000)]) {
      let messages = [{ ...MESSAGE, body: '<p>x'.repeat(60_000), plainBody }]
      assert.equal(conversationHtml({ ...PAGE, messages }), null)
    }
  })

  it('keeps a plain text as it was written, its lines and what looks like a tag', () => {
    let text = 'Souhlasím.\r\nS pozdravem\n<Klára>'
    for (let body of [text, '']) {
      let html = page({ messages: [{ ...MESSAGE, body, plainBody: text }] })
      assert.ok(html.includes('<p>Souhlasím.<br>S pozdravem<br>&lt;Klára&gt;</p>'))
    }
  })
})
