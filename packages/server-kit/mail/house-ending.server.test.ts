import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { houseEnding } from './house-ending.server.ts'

const SMALL = 'margin:0 0 8px;font-size:13px;line-height:1.6'

describe('the ending of an e-mail', () => {
  it('puts the sign-off, the magazine, the question, the association and the reason in that order', () => {
    let html = houseEnding({
      question: 'Máte dotaz? Odpovězte na tento e-mail.',
      reason: 'Proto.',
      signOff: 'S pozdravem',
    })
    let order = [
      'S\u00a0pozdravem',
      '>Vedneměsíčník<',
      'Máte dotaz?',
      'IČO: 22851356',
      'Proto.',
    ].map((part) => html.indexOf(part))

    assert.ok(order.every((at, index) => at >= 0 && (index === 0 || at > (order[index - 1] ?? 0))))
    assert.equal(html.split(`style="${SMALL}"`).length - 1, 3)
  })

  it('leaves out the question where an e-mail has none, sets no colour, and ties one-letter words', () => {
    let html = houseEnding({ reason: 'Psali jsme v <noci>.', signOff: 'S pozdravem' })

    assert.equal(html.split(`style="${SMALL}"`).length - 1, 2)
    assert.match(html, /S\u00a0pozdravem/)
    assert.match(html, /v\u00a0&lt;noci&gt;\./)
    assert.doesNotMatch(html, /color|opacity|background/)
  })

  it('says when the data is deleted between the question and the association', () => {
    let html = houseEnding({
      question: 'Otázka.',
      reason: 'Proto.',
      retention: ['Smažeme je v pátek.'],
      signOff: 'S pozdravem',
    })
    let order = ['Otázka.', 'Smažeme je v\u00a0pátek.', 'IČO:', 'Proto.'].map((part) =>
      html.indexOf(part),
    )
    assert.ok(order.every((at, index) => at > (order[index - 1] ?? -1)))
  })

  it('keeps its space above when the name of the magazine signs alone', () => {
    let html = houseEnding({ reason: 'Proto.' })
    assert.match(html, /^<p style="margin:24px 0 24px;[^"]*">Vedneměsíčník<\/p>/)
  })

  it('leaves lines the e-mail tied itself as they are', () => {
    let html = houseEnding({ areTied: true, reason: 'Schůzka Co s tím.', signOff: 'Ahoj' })
    assert.match(html, /Schůzka Co s tím\./)
  })
})
