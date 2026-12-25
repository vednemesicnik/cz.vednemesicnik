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

  it('shortens a long quote under Outlook’s headers and keeps them', () => {
    let headers = [
      '> Od: Publikace <publikace@vednemesicnik.test>',
      '> Odesláno: čtvrtek 24. prosince 2026 9:12',
      '> Předmět: Žádost o potvrzení souhlasu [k3x9]',
    ]
    let text = ['Souhlasím', ...headers, ...LONG_QUOTE, 'Ale bez třetího.'].join('\n')
    let parts = replyParts(storedReplyText(text))
    assert.deepEqual(
      parts?.map(({ kind }) => kind),
      ['own', 'quoted', 'own'],
    )
    assert.ok(parts?.[1]?.text.startsWith(headers.join('\n').replaceAll('> ', '')))
  })

  it('keeps the objection under a long quote whose introduction it does not know', () => {
    let text = ['Souhlasím', '--- Původní zpráva ---', ...LONG_QUOTE, 'Ale bez třetího.'].join('\n')
    let stored = storedReplyText(text)
    assert.ok(stored.length <= REPLY_TEXT_LIMIT)
    assert.match(stored, /^Souhlasím\n--- Původní zpráva ---\n> 1\. dílo/)
    assert.match(stored, /\n> …\nAle bez třetího\.$/)
  })

  it('lets a long quote take no room from a short one', () => {
    let text = [INTRO, ...LONG_QUOTE, 'Ještě:', '> třetí obrázek vynechte', 'Díky'].join('\n')
    assert.match(storedReplyText(text), /\n> …\nJeště:\n> třetí obrázek vynechte\nDíky$/)
  })

  it('counts no long run of blank lines against the words under it', () => {
    let text = `${INTRO}\n> Dobrý den${'\n'.repeat(12_000)}Ale bez třetího.`
    assert.equal(storedReplyText(text), `${INTRO}\n> Dobrý den\n\nAle bez třetího.`)
  })

  it('keeps the headers of a quote answered in many places', () => {
    let headers = ['> ________________', '', '> Od: Publikace <publikace@vednemesicnik.test>']
    let answered = LONG_QUOTE.slice(0, 110).flatMap((line, index) => [
      `${line}, ${'zdroj '.repeat(12)}`,
      `${index + 1} ano`,
    ])
    let stored = storedReplyText(['Souhlasím', ...headers, ...answered, 'Poslední ne.'].join('\n'))
    assert.ok(stored.length <= REPLY_TEXT_LIMIT)
    assert.equal(replyParts(stored)?.at(-1)?.text, '110 ano\nPoslední ne.')
  })

  it('leaves out the middle of what has no quote, and of words longer than the limit', () => {
    let words = `Souhlasím ${'a'.repeat(REPLY_TEXT_LIMIT)} ale bez třetího.`
    for (let text of [words, `${INTRO}\n> Dobrý den\n${words}`]) {
      let stored = storedReplyText(text)
      assert.ok(stored.length <= REPLY_TEXT_LIMIT)
      assert.match(stored, /Souhlasím a+\n…\na+ ale bez třetího\.$/)
    }
  })
})
