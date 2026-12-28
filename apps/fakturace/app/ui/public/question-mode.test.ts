import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { asCard, wantsCard } from './question-mode.ts'

/**
 * The marker that says which surface an act's address is being asked for.
 *
 * Small enough to read, and load-bearing enough that getting it wrong is silent: a marker the
 * server does not recognise answers the card's frame with a whole page, which renders a second
 * document inside the card and typechecks perfectly.
 */

function url(href: string): URL {
  return new URL(href, 'http://localhost')
}

describe('the card marker', () => {
  it('is what the frame asks with, and what the server reads back', () => {
    assert.equal(wantsCard(url(asCard('/invoices/issued/i42/cancel'))), true)
  })

  it('is absent from the address a trigger links to', () => {
    assert.equal(wantsCard(url('/invoices/issued/i42/cancel')), false)
  })

  /* Nothing in the app links to an act with a query today, and nothing stops one: a marker
     appended with `?` twice is an address the router answers 404 on. */
  it('joins an address that already carries a query', () => {
    assert.equal(wantsCard(url(asCard('/sign-out?next=%2Finvoices'))), true)
    assert.match(asCard('/sign-out?next=%2Finvoices'), /\?next=%2Finvoices&card$/)
  })
})
