import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import type { Customer } from '../../domain/customer.ts'
import type { CustomerTab } from './customer-layout.tsx'
import { CustomerLayout } from './customer-layout.tsx'
import { renderPages } from '../../test-middleware.server.ts'

/**
 * The promise this block makes is that it does not move when you switch tabs, and that
 * is not something the four pages can be read for — each one now says nine lines and the
 * rest is `CustomerLayout`'s. The only way to see it is to render all three and compare
 * the bytes.
 *
 * Rendered through the app's own stack minus what a URL has nothing to do with, the same
 * trimming `app/ui/layout/component.test.tsx` explains. `csrf()` is not optional here:
 * an archived customer's head is a POST form, so it renders a token.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

const TABS: CustomerTab[] = ['overview', 'recurrence', 'details']

function aCustomer(overrides: Partial<Customer> = {}): Customer {
  return {
    archived: false,
    ccEmail: '',
    city: 'Brno',
    contactName: '',
    created: null,
    delivery: 'email',
    dueDays: null,
    email: 'ucetni@external.test',
    founder: '',
    identificationNumber: '12345678',
    id: 'c1',
    name: 'Příkladná s. r. o.',
    note: '',
    payment: 'bank',
    phone: '',
    rounding: 'none',
    street: 'Příkladná 5',
    taxNumber: '',
    updated: null,
    zip: '000 05',
    ...overrides,
  }
}

async function blockFor(customer: Customer, current: CustomerTab, planCount = 2) {
  let router = createRouter({
    middleware: [
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
    ],
  })

  router.get('/customers/c1', (context) =>
    context.render(
      <CustomerLayout
        current={current}
        customer={customer}
        editor={EDITOR}
        orgName="Vedneměsíčník, z. s."
        recurrenceCount={planCount}
        title="Příkladná s. r. o."
      >
        <p>obsah záložky</p>
      </CustomerLayout>,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/customers/c1'))
  assert.equal(response.status, 200)

  return await response.text()
}

/**
 * From the heading to the end of the tab strip.
 *
 * The trail above it is left out on purpose — it is the one part of the block the design
 * lets differ, because the overview is the customer rather than a step below it. Its
 * shape is checked separately below.
 */
function head(html: string) {
  let start = html.indexOf('<h1')
  let tabs = html.indexOf('aria-label="Části odběratele"')
  let end = html.indexOf('</nav>', tabs) + '</nav>'.length

  assert.ok(start !== -1 && tabs !== -1, 'the block should carry a heading and a tab strip')

  return (
    html
      .slice(start, end)
      // Which tab is current is the one thing inside it that is meant to vary.
      .replaceAll(' aria-current="page"', '')
      /*
       * An archived customer's head is a POST form, and each render here stands up its
       * own router and session store — so the token differs between the three renders
       * for a reason that has nothing to do with the block.
       */
      .replace(/(name="_csrf" type="hidden" value=")[0-9a-f]+/, '$1…')
  )
}

describe('CustomerLayout', () => {
  it('draws the same head on all three tabs', async () => {
    let customer = aCustomer()
    let heads = await Promise.all(TABS.map((tab) => blockFor(customer, tab).then(head)))

    assert.equal(heads[1], heads[0])
    assert.equal(heads[2], heads[0])
  })

  it('draws the same head on all three tabs of an archived customer', async () => {
    let customer = aCustomer({ archived: true })
    let heads = await Promise.all(TABS.map((tab) => blockFor(customer, tab).then(head)))

    assert.equal(heads[1], heads[0])
    assert.equal(heads[2], heads[0])
  })

  it('carries no description line under the name', async () => {
    let block = head(await blockFor(aCustomer(), 'overview'))

    // The three fragments the pages used to put there, one per page.
    assert.doesNotMatch(block, /organizace/)
    assert.doesNotMatch(block, /poslední faktura/)
    assert.doesNotMatch(block, /bez pravidla/)
  })

  it('leaves the overview its own name as the last crumb, unlinked', async () => {
    let overview = await blockFor(aCustomer(), 'overview')
    let details = await blockFor(aCustomer(), 'details')

    // On Přehled the name is the page; a link there would point at itself.
    assert.doesNotMatch(overview, /<a[^>]*>Příkladná s\. r\. o\.<\/a>/)
    assert.match(details, /<a[^>]*>Příkladná s\. r\. o\.<\/a>/)
    assert.match(details, /Údaje/)
  })

  /*
   * `04 Navigace a hlášky`, spec *Drobečky a hlavička stránky*: *„Jméno pojmenuje rozsah, ve kterém se
   * skáče."* This screen is where all three the app has stand together — the app, one record,
   * this page — so it is where the rule is worth holding.
   *
   * The count is the half that catches what the names cannot: a landmark added later fails
   * here whatever it ends up being called, which is the case a list of three strings would
   * wave through. Compared sorted, because DOM order is not the ladder's order — the trail
   * is rendered above the tab strip.
   */
  it('names every navigation landmark it offers', async () => {
    let html = await blockFor(aCustomer(), 'overview')
    let navs = html.match(/<nav[^>]*>/g) ?? []

    assert.equal(navs.length, 3, 'a navigation landmark came or went')
    for (let nav of navs) assert.match(nav, /aria-label="[^"]+"/)

    assert.deepEqual(
      navs.map((nav) => /aria-label="([^"]+)"/.exec(nav)?.[1]).sort(),
      ['Cesta ke stránce', 'Sekce aplikace', 'Části odběratele'].sort(),
    )
  })
})

/*
 * `9g`: *„Stojí v obsahu — na obrazovce se záložkami pod nimi, ne mezi nadpisem a záložkami"*,
 * and the slot in the frame of the screen *„zůstává jen pro obrazovky bez záložek"*. Both halves
 * are load-bearing here: the strip and the heading are one block that must not move, and the
 * browser module that raises the banner finds it by one attribute, so a second copy from the
 * shell would make which one gets the message a matter of document order.
 */
describe('the banner a browser module can raise', () => {
  it('stands under the tabs, once, on every tab', async () => {
    for (let tab of TABS) {
      let html = await blockFor(aCustomer(), tab)

      assert.equal(
        [...html.matchAll(/data-screen-banner/g)].length,
        1,
        `${tab} draws a number of banners that is not one`,
      )
      assert.ok(
        html.indexOf('data-screen-banner') > html.indexOf('aria-label="Části odběratele"'),
        `${tab} draws the banner above its own tab strip`,
      )
    }
  })

  it('is outside the head the three tabs share, so it cannot move it', async () => {
    let block = head(await blockFor(aCustomer(), 'overview'))

    assert.doesNotMatch(block, /data-screen-banner/)
  })
})

describe('CustomerLayout actions', () => {
  it('offers editing and a new invoice to a customer who can be invoiced', async () => {
    let block = head(await blockFor(aCustomer(), 'overview'))

    assert.match(block, />Upravit</)
    assert.match(block, />Nová faktura</)
    assert.doesNotMatch(block, /Archivovaný|Chybí údaje/)
  })

  it('withholds the new invoice from a customer with no address', async () => {
    let block = head(await blockFor(aCustomer({ city: '', zip: '' }), 'overview'))

    assert.match(block, />Upravit</)
    // Not greyed out but absent: the band under the tabs already names the obstacle.
    assert.doesNotMatch(block, />Nová faktura</)
    assert.match(block, />Chybí údaje</)
  })

  it('offers an archived customer only the way back out', async () => {
    let block = head(await blockFor(aCustomer({ archived: true }), 'overview'))

    assert.match(block, />Vrátit z archivu</)
    assert.doesNotMatch(block, />Upravit</)
    assert.doesNotMatch(block, />Nová faktura</)
    assert.match(block, />Archivovaný</)
  })

  it('marks an archived customer archived rather than incomplete', async () => {
    let block = head(await blockFor(aCustomer({ archived: true, city: '', zip: '' }), 'overview'))

    assert.match(block, />Archivovaný</)
    assert.doesNotMatch(block, />Chybí údaje</)
  })
})
