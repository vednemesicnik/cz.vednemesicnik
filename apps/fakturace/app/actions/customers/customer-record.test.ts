import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { AUTHOR, customer, draft, EDITOR, plan } from '../../data/test-data.server.ts'
import type { Customer, CustomerDraft } from '../../domain/customer.ts'
import { today } from '../../domain/dates.ts'
import type { InvoiceDraft } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'
import { type CustomersApp, startCustomersApp } from './customers-test.server.ts'

/* The pages of one customer, _Přehled_ and _Údaje_, and the questions over them, through the
   whole app. */

let app: CustomersApp

beforeAll(async () => {
  app = await startCustomersApp()
})

afterAll(() => app.close())

function add(overrides: Partial<CustomerDraft> = {}): Promise<Customer> {
  return app.repository.createCustomer(customer({ name: 'Škola Příklad', ...overrides }), AUTHOR)
}

async function issueFor(customerId: string, overrides: Partial<InvoiceDraft> = {}) {
  let created = await app.repository.createDraft(draft({ customerId, ...overrides }), EDITOR)
  return app.repository.issueInvoice(created.id, EDITOR)
}

function addPlan(customerId: string) {
  return app.repository.createRecurrencePlan(customerId, plan(), AUTHOR)
}

const LATE = {
  dueDate: today().subtract({ days: 12 }),
  issueDate: today().subtract({ days: 26 }),
}

/** From the name to the end of the tabs, without what differs by the request. */
function headOf(html: string): string {
  let start = html.indexOf('<h1')
  let tabs = html.indexOf('aria-label="Části odběratele"')
  assert.ok(start !== -1 && tabs !== -1, 'the page has no name or no tabs')

  return html
    .slice(start, html.indexOf('</nav>', tabs))
    .replaceAll(' aria-current="page"', '')
    .replace(/(name="_csrf" type="hidden" value=")[^"]+/, '$1')
    .replace(/<!--.*?-->/g, '')
}

describe('the head of a customer', () => {
  it('is the same on all three tabs, in the archive too', async () => {
    let { id } = await add()
    for (let archived of [false, true]) {
      await app.repository.setCustomerArchived(id, archived, AUTHOR)
      let overview = headOf(await app.page(routes.customers.detail.href({ id })))

      assert.equal(headOf(await app.page(routes.customers.details.href({ id }))), overview)
      assert.equal(headOf(await app.page(routes.customers.recurrence.index.href({ id }))), overview)
    }
  })

  it('offers an invoice and the edit', async () => {
    let head = headOf(await app.page(routes.customers.detail.href({ id: (await add()).id })))

    assert.match(head, />Nová faktura</)
    assert.match(head, />Upravit</)
    assert.doesNotMatch(head, /Archivovaný|Chybí údaje/)
  })

  it('offers no invoice while the address is missing', async () => {
    let { id } = await add({ city: '', zip: '' })
    let html = await app.page(routes.customers.detail.href({ id }))

    assert.match(headOf(html), />Chybí údaje</)
    assert.doesNotMatch(headOf(html), />Nová faktura</)
    assert.match(html, /Chybí obec a PSČ/)
  })

  it('offers only the way back to a customer in the archive', async () => {
    let { id } = await add({ city: '', zip: '' })
    await app.repository.setCustomerArchived(id, true, AUTHOR)
    let head = headOf(await app.page(routes.customers.detail.href({ id })))

    assert.match(head, />Archivovaný</)
    assert.match(head, />Vrátit z archivu</)
    assert.doesNotMatch(head, />Nová faktura<|>Upravit<|>Chybí údaje</)
  })
})

describe('Přehled', () => {
  it('names what is late, not the whole debt, and leads to the reminder', async () => {
    let { id } = await add()
    let late = await issueFor(id, LATE)
    await issueFor(id, { dueDate: today().add({ days: 14 }), issueDate: today() })
    let html = await app.page(routes.customers.detail.href({ id }))

    assert.match(html, /Po splatnosti 12 dní · 200,00 Kč/)
    assert.ok(html.includes(`K faktuře ${late.number} můžete poslat upomínku. Zatím k ní neodešla`))
    assert.match(html, new RegExp(`href="[^"]*${late.id}[^"]*"[^>]*>Poslat upomínku`))
  })

  it('has no red band when nothing is late', async () => {
    let { id } = await add()
    await issueFor(id, { dueDate: today().add({ days: 14 }), issueDate: today() })

    assert.doesNotMatch(await app.page(routes.customers.detail.href({ id })), /po splatnosti/)
  })

  it('writes Při předání for an invoice paid when it is handed over', async () => {
    for (let payment of ['cash', 'card'] as const) {
      let { id } = await add()
      await issueFor(id, { payment })

      assert.match(await app.page(routes.customers.detail.href({ id })), /Při předání/)
    }
  })

  it('says once that a draft has no number', async () => {
    let { id } = await add()
    await app.repository.createDraft(draft({ customerId: id }), EDITOR)
    let html = await app.page(routes.customers.detail.href({ id }))

    /* In the table and in the phone's list, the tag beside it says nothing more. */
    assert.equal(html.match(/>bez čísla</g)?.length, 2)
  })

  it('offers the first invoice and a standing order when there is neither', async () => {
    let { id } = await add()
    let html = await app.page(routes.customers.detail.href({ id }))

    assert.match(html, /Pro tohoto odběratele tu zatím nejsou žádné faktury/)
    assert.match(html, new RegExp(`href="[^"]*customer=${id}"[^>]*>Nová faktura`))
    assert.match(html, />Nastavit opakování</)
    assert.doesNotMatch(html, /Opakování není nastavené/)
  })

  it('leaves the standing order to its band once there is one', async () => {
    let { id } = await add()
    await addPlan(id)
    let html = await app.page(routes.customers.detail.href({ id }))

    assert.match(html, /Opakované faktury · 1 pravidlo/)
    assert.doesNotMatch(html, />Nastavit opakování</)
  })

  it('says what the first invoice waits for, before that one can go without an e-mail', async () => {
    let { id } = await add({ city: '', email: '', street: '', zip: '' })
    let html = await app.page(routes.customers.detail.href({ id }))

    assert.match(html, /Abyste mohli vystavit fakturu, doplňte ulici, obec a PSČ/)
    assert.doesNotMatch(html, />Nová faktura<|i bez e-mailu/)

    let reachable = await add({ email: '' })
    let other = await app.page(routes.customers.detail.href({ id: reachable.id }))
    assert.match(other, /Fakturu můžete vystavit i bez e-mailu/)
  })

  it('offers a customer in the archive no step', async () => {
    let { id } = await add({ email: '' })
    await app.repository.setCustomerArchived(id, true, AUTHOR)
    let html = await app.page(routes.customers.detail.href({ id }))

    assert.match(html, /Pro tohoto odběratele tu zatím nejsou žádné faktury/)
    assert.doesNotMatch(html, />Nová faktura<|>Nastavit opakování<|i bez e-mailu/)
  })
})

describe('Archivovat odběratele?', () => {
  it('asks over Údaje, archives, says so and pauses the standing orders', async () => {
    let { id } = await add()
    await addPlan(id)
    let question = await app.page(routes.customers.askArchive.href({ id }))

    assert.match(question, /<h1[^>]*>Škola Příklad</)
    assert.match(question, /Archivovat odběratele\?/)
    assert.match(question, /Pravidlo opakování se pozastaví/)

    let answer = await app.post(routes.customers.archive.href({ id }))
    assert.equal(answer.headers.get('Location'), routes.customers.details.href({ id }))
    let html = await app.page(routes.customers.details.href({ id }))
    assert.match(html, />Archivovaný</)
    assert.match(html, /Pravidlo opakování zůstane i po vrácení odběratele pozastavené/)
  })

  it('does not ask about a customer who is there, and brings them back', async () => {
    let { id } = await add()
    await app.repository.setCustomerArchived(id, true, AUTHOR)

    let asked = await app.browser.get(routes.customers.askArchive.href({ id }))
    assert.equal(asked.headers.get('Location'), routes.customers.details.href({ id }))

    let restored = await app.post(routes.customers.restore.href({ id }))
    assert.equal(restored.headers.get('Location'), routes.customers.detail.href({ id }))
    assert.equal((await app.repository.getCustomer(id))?.archived, false)
  })
})

describe('Smazat odběratele?', () => {
  it('asks about a customer nothing holds, and deletes them', async () => {
    let { id } = await add({ name: 'Omylem Založený' })
    let action = routes.customers.delete.href({ id })

    assert.match(await app.page(routes.customers.askDelete.href({ id })), /Smazat odběratele\?/)
    assert.equal((await app.post(action)).headers.get('Location'), routes.customers.index.href())
    assert.equal(await app.repository.getCustomer(id), null)
  })

  it('says what holds the customer, and offers the archive', async () => {
    let { id } = await add()
    await issueFor(id, LATE)
    await addPlan(id)
    let html = await app.page(routes.customers.askDelete.href({ id }))

    assert.match(html, /Tohoto odběratele smazat nejde/)
    assert.match(html, /1 faktura · nezaplaceno 200,00 Kč · 1 faktura po splatnosti/)
    assert.match(html, /1 pravidlo „Vedení kroužku školních médií“/)
    assert.ok(html.includes(`action="${routes.customers.archive.href({ id })}"`))
    assert.ok(!html.includes(`action="${routes.customers.delete.href({ id })}"`))
  })

  it('leaves a customer who is in the archive only the way back', async () => {
    let { id } = await add()
    await issueFor(id)
    await app.repository.setCustomerArchived(id, true, AUTHOR)
    let html = await app.page(routes.customers.askDelete.href({ id }))

    assert.match(html, /Odběratel už je v archivu/)
    assert.ok(!html.includes(`action="${routes.customers.archive.href({ id })}"`))
  })

  it('refuses a deletion sent while something holds them, and says why', async () => {
    let { id } = await add()
    await issueFor(id)
    let answer = await app.post(routes.customers.delete.href({ id }))

    assert.equal(answer.headers.get('Location'), routes.customers.askDelete.href({ id }))
    assert.ok((await app.repository.getCustomer(id)) !== null)
  })

  it('is not there for a customer nobody added', async () => {
    for (let ask of [routes.customers.askDelete, routes.customers.askArchive]) {
      assert.equal((await app.browser.get(ask.href({ id: 'nikdo-takovy' }))).status, 404)
    }
  })
})
