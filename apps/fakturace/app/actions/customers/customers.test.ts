import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { AUTHOR, customer, draft, EDITOR } from '../../data/test-data.server.ts'
import { today } from '../../domain/dates.ts'
import { routes } from '../../routes.ts'
import { type CustomersApp, startCustomersApp } from './customers-test.server.ts'

/* The list of the customers (`4a`) and the form that adds and changes one (`1m`), through the
   whole app. */

let app: CustomersApp

beforeAll(async () => {
  app = await startCustomersApp()
})

afterAll(() => app.close())

const LIST = routes.customers.index.href()

const FIELDS = {
  email: 'ucetni@external.test',
  name: 'Družstvo Příklad',
}

describe('Odběratelé', () => {
  it('list who owes how much, and lead to the reminder of a late invoice', async () => {
    let school = await app.repository.createCustomer(customer({ name: 'Žižkovská škola' }), AUTHOR)
    await app.repository.createCustomer(
      customer({ identificationNumber: '', name: 'Řehoř Bezdlužný' }),
      AUTHOR,
    )
    let late = await app.repository.createDraft(
      draft({
        customerId: school.id,
        dueDate: today().subtract({ days: 12 }),
        issueDate: today().subtract({ days: 26 }),
      }),
      EDITOR,
    )
    await app.repository.issueInvoice(late.id, EDITOR)

    let html = await app.page(LIST)

    assert.match(html, /12 dní po splatnosti/)
    assert.match(html, /u 6 odběratelů/)
    assert.ok(html.includes(`href="${routes.customers.detail.href({ id: school.id })}"`))
    assert.match(html, new RegExp(`href="[^"]*${late.id}[^"]*"[^>]*>Poslat upomínku`))
    assert.match(html, /aria-label="Nová faktura: Řehoř Bezdlužný"/)
  })

  it('offer a customer in the archive only the way back, and the reminder of what is owed', async () => {
    let archived = await app.repository.createCustomer(customer({ name: 'Zavřený klub' }), AUTHOR)
    await app.repository.setCustomerArchived(archived.id, true, AUTHOR)
    let restore = routes.customers.restore.href({ id: archived.id })
    let page = () => app.page(`${LIST}?q=zavreny`)

    let html = await page()
    assert.match(html, />Archivovaný</)
    assert.match(html, /aria-label="Vrátit z archivu: Zavřený klub"/)
    assert.ok(html.includes(`action="${restore}"`))
    assert.ok(!html.includes(routes.customers.edit.href({ id: archived.id })))
    assert.ok(!html.includes(`customer=${archived.id}`))

    let late = await app.repository.createDraft(
      draft({
        customerId: archived.id,
        dueDate: today().subtract({ days: 12 }),
        issueDate: today().subtract({ days: 26 }),
      }),
      EDITOR,
    )
    await app.repository.issueInvoice(late.id, EDITOR)

    let owing = await page()
    assert.match(owing, /aria-label="Poslat upomínku: Zavřený klub"/)
    assert.ok(owing.includes(`action="${restore}"`))
  })

  it('find by a name without its accents', async () => {
    let html = await app.page(`${LIST}?q=zizkovska`)

    assert.match(html, /Žižkovská škola/)
    assert.doesNotMatch(html, /Řehoř Bezdlužný/)
  })

  it('say where a search in a filter looked, and offer to look everywhere', async () => {
    let html = await app.page(`${LIST}?filter=owing&q=bezdluzny`)

    assert.match(html, /Pro „bezdluzny“ se nenašel nikdo, komu zbývá něco zaplatit/)
    assert.match(html, /V celém seznamu se našel 1 odběratel\./)
    assert.match(html, /href="\/customers\?q=bezdluzny"[^>]*>Hledat ve všech/)
  })

  it('offer to give up a search that finds nobody at all', async () => {
    let html = await app.page(`${LIST}?q=nikdo`)

    assert.match(html, /href="\/customers"[^>]*>Zrušit hledání/)
    assert.match(html, /Pro „nikdo“ se nenašel žádný odběratel/)
    assert.match(
      await app.page(`${LIST}?filter=owing&q=nikdo`),
      /Ani v celém seznamu se pro „nikdo“ nic nenašlo/,
    )
  })
})

describe('Nový odběratel', () => {
  it('needs a name and an e-mail, and opens the customer it adds', async () => {
    let answer = await app.post(routes.customers.create.href(), FIELDS)
    assert.equal(answer.status, 303)

    let html = await app.page(answer.headers.get('Location') ?? '')
    assert.match(html, /<h1[^>]*>Družstvo Příklad</)
  })

  it('comes back at 400 with what was typed and what is wrong', async () => {
    let answer = await app.post(routes.customers.create.href(), {
      ...FIELDS,
      dueDays: '999999999',
      identificationNumber: '123',
      name: 'Rozepsaný odběratel',
    })
    let html = await textOf(answer)

    assert.equal(answer.status, 400)
    assert.match(html, /value="Rozepsaný odběratel"/)
    assert.equal(html.match(/aria-invalid="true"/g)?.length, 2)
    /* One of them is where the person goes on. */
    assert.match(html, /<input[^>]*autofocus[^>]*name="identificationNumber"/)
  })
})

describe('Upravit údaje', () => {
  it('saves, says so and goes back to Údaje', async () => {
    let { id } = await app.repository.createCustomer(customer({ name: 'Spolek Příklad' }), AUTHOR)
    let answer = await app.post(routes.customers.update.href({ id }), {
      ...FIELDS,
      dueDays: '30',
      name: 'Spolek Příklad 2',
    })

    assert.equal(answer.headers.get('Location'), routes.customers.details.href({ id }))
    let html = await app.page(routes.customers.details.href({ id }))
    assert.match(html, /<h1[^>]*>Spolek Příklad 2</)
    assert.match(html, /30 dní/)
  })

  it('is not there for a customer nobody added', async () => {
    let answer = await app.browser.get(routes.customers.edit.href({ id: 'nikdo-takovy' }))
    assert.equal(answer.status, 404)
  })
})
