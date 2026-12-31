import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { askedFrom, askedOnHref, hrefFrom } from './asked-from.ts'

const INVOICE = { customerId: 'CUSTOMER', id: 'INVOICE' }
const ACT = '/invoices/issued/INVOICE/cancel'

describe('askedFrom', () => {
  it('leads back to the list with its year, filter, search and page', () => {
    let from = askedFrom(
      new URL(`https://app.test${ACT}?from=list&year=2026&status=unpaid&q=nov&page=3`),
    )
    assert.equal(
      askedOnHref(INVOICE, from),
      '/invoices/issued?year=2026&status=unpaid&q=nov&page=3',
    )
    assert.equal(hrefFrom(ACT, from), `${ACT}?from=list&year=2026&status=unpaid&q=nov&page=3`)
  })

  it('leads back to the page it names, and to the invoice from anywhere else', () => {
    for (let [from, href] of [
      ['customer', '/customers/CUSTOMER'],
      ['edit', '/invoices/issued/INVOICE/edit'],
      ['preview', '/invoices/issued/INVOICE/preview'],
      ['https://external.test/', '/invoices/issued/INVOICE'],
    ] as const) {
      let asked = askedFrom(new URL(`https://app.test${ACT}?${new URLSearchParams({ from })}`))
      assert.equal(askedOnHref(INVOICE, asked), href)
    }
    assert.equal(hrefFrom(ACT, askedFrom(new URL(`https://app.test${ACT}`))), ACT)
  })

  it('falls back to what the list shows anyway when its parameters make no sense', () => {
    let from = askedFrom(new URL(`https://app.test${ACT}?from=list&year=x&status=x&page=0`))
    assert.equal(askedOnHref(INVOICE, from), '/invoices/issued')
  })
})
