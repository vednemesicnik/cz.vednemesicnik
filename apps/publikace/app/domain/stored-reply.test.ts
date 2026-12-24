import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { replyParts } from './reply-parts.ts'
import { REPLY_TEXT_LIMIT, storedReplyText } from './stored-reply.ts'

const INTRO = 'Dne 24. 12. 2026 v 9:12 Publikace <publikace@vednemesicnik.test> napsal:'
const LONG_QUOTE = Array.from({ length: 400 }, (_, index) => `> ${index + 1}. dílo, autor neuveden`)

describe('storedReplyText', () => {
  it('keeps a reply within the limit as it came', () => {
    let text = `Souhlasím\r\n${INTRO}\r\n> Dobrý den\r\nAle bez třetího.`
    assert.equal(storedReplyText(text), text)
  })

  it('shortens a long quote rather than the objection under it', () => {
    let text = ['Souhlasím', INTRO, ...LONG_QUOTE, 'Ale bez třetího obrázku.'].join('\n')
    let stored = storedReplyText(text)
    assert.ok(text.length > REPLY_TEXT_LIMIT)
    assert.ok(stored.length <= REPLY_TEXT_LIMIT)
    assert.ok(stored.length > REPLY_TEXT_LIMIT - 100, 'as much of the quote as fits')
    assert.match(stored, /> 1\. dílo, autor neuveden\n/)
    assert.match(stored, /\n> …\nAle bez třetího obrázku\.$/)
    assert.deepEqual(
      replyParts(stored)?.map(({ kind }) => kind),
      ['own', 'quoted', 'own'],
    )
    assert.equal(storedReplyText(stored), stored)
  })

  it('keeps every answer written between the lines of a long quote', () => {
    let text = [INTRO, ...LONG_QUOTE, 'První ano.', ...LONG_QUOTE, 'Druhé ne.'].join('\n')
    let stored = storedReplyText(text)
    assert.ok(stored.length <= REPLY_TEXT_LIMIT)
    assert.deepEqual(
      replyParts(stored)?.flatMap((part) => (part.kind === 'own' ? [part.text] : [])),
      ['První ano.', 'Druhé ne.'],
    )
  })

  it('cuts at the limit what has no quote it knows, and words longer than the limit', () => {
    let words = 'a'.repeat(REPLY_TEXT_LIMIT + 10)
    assert.equal(storedReplyText(words), words.slice(0, REPLY_TEXT_LIMIT))
    let stored = storedReplyText(`${INTRO}\n> Dobrý den\n${words}`)
    assert.equal(stored.length, REPLY_TEXT_LIMIT)
  })
})
