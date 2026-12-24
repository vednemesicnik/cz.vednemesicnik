import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { REPLY_UNDER_QUOTE } from '../../seed-replies.server.ts'
import { quoteOf } from './quote-view.ts'

const MORE = '/review?whole=1#reply-1'
const LONG = Array.from({ length: 13 }, (_, index) => `${index + 1}. řádek`).join('\n')

describe('quoteOf', () => {
  it('cuts nothing off a reply with a quote it knows, however long the reply is', () => {
    for (let text of [REPLY_UNDER_QUOTE, `${REPLY_UNDER_QUOTE}\n${LONG}`]) {
      let quote = quoteOf(text, { isWhole: false, moreHref: MORE })
      assert.equal(quote.isClamped, false)
      assert.equal(quote.moreHref, null)
      assert.deepEqual(
        quote.parts.map(({ kind }) => kind),
        ['own', 'quoted', 'own'],
      )
    }
  })

  it('cuts any other long reply, with the way to the whole of it', () => {
    let parts = [{ kind: 'own', text: LONG }]
    assert.deepEqual(quoteOf(LONG, { isWhole: false, moreHref: MORE }), {
      isClamped: true,
      moreHref: MORE,
      parts,
    })
    assert.deepEqual(quoteOf(LONG, { isWhole: true, moreHref: MORE }), {
      isClamped: false,
      moreHref: null,
      parts,
    })
  })

  it('shows a short reply, or none, as it is', () => {
    assert.deepEqual(quoteOf('ok, souhlas', { isWhole: false, moreHref: MORE }).parts, [
      { kind: 'own', text: 'ok, souhlas' },
    ])
    assert.deepEqual(quoteOf(null, { isWhole: false, moreHref: MORE }).parts, [
      { kind: 'own', text: '' },
    ])
  })
})
