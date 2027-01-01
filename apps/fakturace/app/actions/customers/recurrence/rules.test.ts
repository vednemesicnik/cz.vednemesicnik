import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { AUTHOR, customer, draft, EDITOR, plan } from '../../../data/test-data.server.ts'
import { today } from '../../../domain/dates.ts'
import type { CustomerDraft } from '../../../domain/customer.ts'
import { routes } from '../../../routes.ts'
import { type SignedInApp, startSignedInApp } from '../../../signed-in-app.server.ts'

/* The standing orders of one customer, through the whole app. */

const RECURRENCE = routes.customers.recurrence

let app: SignedInApp

beforeAll(async () => {
  app = await startSignedInApp()
})

afterAll(() => app.close())

const START = today().add({ days: 10 })

const FIELDS = {
  'end.kind': 'when-switched-off',
  'item.description': 'Dílna {mesic}',
  'item.quantity': '2',
  'item.unit': 'ks',
  'item.unitPrice': '1 250,50',
  name: 'Dílna',
  outcome: 'issued',
  period: 'monthly',
  startsOn: START.toString(),
}

async function aCustomer(overrides: Partial<CustomerDraft> = {}) {
  return app.repository.createCustomer(customer(overrides), AUTHOR)
}

async function anIssued(customerId: string) {
  let created = await app.repository.createDraft(
    draft({
      customerId,
      dueDate: today().add({ days: 14 }),
      issueDate: today(),
      orderNumber: 'OBJ-7',
    }),
    EDITOR,
  )
  return app.repository.issueInvoice(created.id, EDITOR)
}

async function aRule(overrides: Parameters<typeof plan>[0] = {}) {
  let { id } = await aCustomer()
  let saved = await app.repository.createRecurrencePlan(
    id,
    plan({ startsOn: START, ...overrides }),
    AUTHOR,
  )
  return { id, planId: saved.id }
}

/** The page of a rule whose draft somebody issued by hand, the customer as they stand since. */
async function pageAfterIssue(address: Partial<CustomerDraft>) {
  let { id } = await aCustomer()
  let saved = await app.repository.createRecurrencePlan(
    id,
    plan({ outcome: 'draft', startsOn: today() }),
    AUTHOR,
  )
  await app.repository.runDueRecurrences(today())
  let left = (await app.repository.listInvoicesForCustomer(id)).find(
    ({ recurrenceId }) => recurrenceId === saved.id,
  )
  await app.repository.issueInvoice(left!.id, EDITOR)
  await app.repository.updateCustomer(id, customer(address), AUTHOR)
  return app.page(RECURRENCE.rule.href({ id, planId: saved.id }))
}

async function stored({ id, planId }: { id: string; planId: string }) {
  let plans = await app.repository.listCustomerRecurrencePlans(id)
  return plans.find((candidate) => candidate.id === planId)
}

function location(answer: Response): string {
  assert.equal(answer.status, 303)
  return answer.headers.get('Location') ?? ''
}

describe('Opakování without a rule', () => {
  it('offers the last invoice, another one, or nothing', async () => {
    let { id } = await aCustomer()
    let tab = RECURRENCE.index.href({ id })
    assert.match(await app.page(tab), /Zatím žádná vystavená faktura/)

    let invoice = await anIssued(id)
    let html = await app.page(tab)
    assert.ok(html.includes(RECURRENCE.fromInvoice.href({ id, invoiceId: invoice.id })))
    assert.ok(html.includes(RECURRENCE.pick.href({ id })))
    assert.ok(html.includes(RECURRENCE.blank.href({ id })))
  })

  it('offers nothing to a customer in the archive, and every way in leads back', async () => {
    let { id } = await aCustomer()
    await app.repository.setCustomerArchived(id, true, AUTHOR)
    let tab = RECURRENCE.index.href({ id })

    assert.equal((await app.page(tab)).match(/Odběratel je v.archivu/g)?.length, 1)
    for (let route of [RECURRENCE.new, RECURRENCE.pick, RECURRENCE.blank]) {
      assert.equal(location(await app.browser.get(route.href({ id }))), tab)
    }
    assert.equal(location(await app.post(RECURRENCE.create.href({ id }), FIELDS)), tab)
  })
})

describe('the band over a rule', () => {
  it('speaks of the rule as it is set now, over a draft left by an older setting', async () => {
    let { id, planId } = await aRule({ outcome: 'draft', startsOn: today() })
    await app.repository.runDueRecurrences(today())
    let page = () => app.page(RECURRENCE.rule.href({ id, planId }))
    assert.match(await page(), /připravují jen koncepty/)

    await app.repository.updateRecurrencePlan(planId, plan({ startsOn: today() }), AUTHOR)
    let html = await page()
    assert.match(html, /Koncept zkontrolujte, fakturu vystavte/)
    assert.doesNotMatch(html, /připravují jen koncepty/)
  })

  it('claims no automatic issue of an invoice somebody issued by hand', async () => {
    let html = await pageAfterIssue({})
    assert.match(html, /čeká na.odeslání/)
    assert.doesNotMatch(html, /automaticky vystavila/)
  })

  it('is one, also where the address is missing', async () => {
    let html = await pageAfterIssue({ city: '', zip: '' })
    assert.match(html, /V.adrese odběratele chybí obec a.PSČ/)
    assert.doesNotMatch(html, /Chybí obec a.PSČ/)
    assert.match(html, /Doplnit údaje odběratele/)
  })
})

describe('Vybrat fakturu', () => {
  it('finds one by a word of an item, over the page it was opened from', async () => {
    let { id } = await aCustomer()
    let invoice = await anIssued(id)
    let find = (query: string) =>
      app.page(`${RECURRENCE.pick.href({ id })}?${new URLSearchParams({ q: query })}`)
    let href = RECURRENCE.fromInvoice.href({ id, invoiceId: invoice.id })
    let dialog = (html: string) => html.slice(html.indexOf('Vybrat fakturu'))

    let html = await find(invoice.number ?? '')
    assert.ok(dialog(html).includes(href))
    assert.ok(dialog(html).includes(`href="${RECURRENCE.index.href({ id })}"`))
    assert.match(await find('ohňostroj'), /Výrazu „ohňostroj“ neodpovídá žádná faktura\./)
  })
})

describe('Nové pravidlo opakování', () => {
  it('starts with the items and the order number of the invoice', async () => {
    let { id } = await aCustomer()
    let invoice = await anIssued(id)
    let html = await app.page(RECURRENCE.fromInvoice.href({ id, invoiceId: invoice.id }))

    assert.match(html, /value="OBJ-7"/)
    assert.match(html, new RegExp(`z.faktury.${invoice.number}`))
    assert.ok(html.includes(`<input name="from" type="hidden" value="${invoice.id}"`))
  })

  it('refuses an invoice of somebody else', async () => {
    let { id } = await aCustomer()
    let other = await anIssued((await aCustomer()).id)
    let answer = await app.browser.get(RECURRENCE.fromInvoice.href({ id, invoiceId: other.id }))
    assert.equal(location(answer), RECURRENCE.new.href({ id }))
  })

  it('saves the rule and opens its page', async () => {
    let { id } = await aCustomer()
    let href = location(await app.post(RECURRENCE.create.href({ id }), FIELDS))
    let [saved] = await app.repository.listCustomerRecurrencePlans(id)

    assert.equal(href, RECURRENCE.rule.href({ id, planId: saved?.id ?? '' }))
    assert.equal(saved?.items[0]?.unitPrice, 125050)
    assert.match(await app.page(href), /<h1[^>]*>Dílna</)
  })

  it('comes back at 400 with what was typed, and the focus on the first refusal', async () => {
    let { id } = await aCustomer()
    let answer = await app.post(RECURRENCE.create.href({ id }), {
      ...FIELDS,
      'item.unitPrice': 'sto',
      period: '',
    })
    assert.equal(answer.status, 400)

    let html = await textOf(Promise.resolve(answer))
    assert.match(html, /Vyberte četnost\./)
    assert.match(html, /value="sto"/)
    assert.match(html, /<input[^>]*autofocus[^>]*name="period"/)
    assert.equal((html.match(/ autofocus/g) ?? []).length, 1)
  })

  it('works without a script: a press among the items draws them again', async () => {
    let { id } = await aCustomer()
    let press = async (intent: string) => {
      let answer = await app.post(RECURRENCE.create.href({ id }), { ...FIELDS, intent })
      assert.equal(answer.status, 200)
      return textOf(Promise.resolve(answer))
    }

    assert.match(await press('add-item'), /Položka.2</)
    assert.match(await press('mark:0:rok'), /value="Dílna \{mesic\}\{rok\}"/)
    assert.deepEqual(await app.repository.listCustomerRecurrencePlans(id), [])
  })
})

describe('Upravit pravidlo opakování', () => {
  it('saves the change over the rule', async () => {
    let rule = await aRule()
    let answer = await app.post(RECURRENCE.update.href(rule), { ...FIELDS, name: 'Kroužek' })

    assert.equal(location(answer), RECURRENCE.rule.href(rule))
    assert.equal((await stored(rule))?.name, 'Kroužek')
  })

  it('leaves an ended rule as it ended', async () => {
    let rule = await aRule()
    await app.repository.endRecurrence(rule.planId, AUTHOR)
    let page = RECURRENCE.rule.href(rule)

    assert.equal(location(await app.browser.get(RECURRENCE.edit.href(rule))), page)
    assert.equal(location(await app.post(RECURRENCE.update.href(rule), FIELDS)), page)
    assert.notEqual((await stored(rule))?.name, FIELDS.name)
  })
})

describe('the dates of the form', () => {
  let ask = (id: string, query: Record<string, string>) =>
    app.browser.get(`${RECURRENCE.schedule.href({ id })}?${new URLSearchParams(query)}`)

  it('come as JSON for the fields it holds, and are never kept', async () => {
    let { id } = await aCustomer()
    let answer = await ask(id, { period: 'monthly', startsOn: START.toString() })

    assert.equal(answer.headers.get('Cache-Control'), 'no-store')
    let schedule = (await answer.json()) as { callout: { title: string }; sample: unknown }
    assert.match(schedule.callout.title, /^První.faktura/)
    assert.notEqual(schedule.sample, null)
  })

  it('are refused for a rule of somebody else', async () => {
    let rule = await aRule()
    let { id } = await aCustomer()
    assert.equal((await ask(id, { plan: rule.planId })).status, 404)
  })
})

describe('the acts on a rule', () => {
  it('pause it and switch it on again', async () => {
    let rule = await aRule()
    let page = RECURRENCE.rule.href(rule)

    assert.equal(location(await app.post(RECURRENCE.pause.href(rule))), page)
    assert.notEqual((await stored(rule))?.paused, null)
    assert.match(await app.page(page), /Pozastaveno/)

    await app.post(RECURRENCE.resume.href(rule))
    assert.equal((await stored(rule))?.paused, null)
  })

  it('ask before the end, and end it for good', async () => {
    let rule = await aRule()
    let page = RECURRENCE.rule.href(rule)

    assert.match(await app.page(RECURRENCE.askEnd.href(rule)), /Ukončit pravidlo opakování\?/)
    assert.equal((await stored(rule))?.ended, null)

    assert.equal(location(await app.post(RECURRENCE.end.href(rule))), page)
    assert.notEqual((await stored(rule))?.ended, null)
    assert.equal(location(await app.browser.get(RECURRENCE.askEnd.href(rule))), page)
  })

  it('ask before the deletion, and say it is gone', async () => {
    let rule = await aRule()
    assert.match(await app.page(RECURRENCE.askDelete.href(rule)), /Smazat pravidlo opakování\?/)

    let tab = location(await app.post(RECURRENCE.delete.href(rule)))
    assert.equal(tab, RECURRENCE.index.href({ id: rule.id }))
    assert.equal(await stored(rule), undefined)
    assert.match(await textOf(app.browser.get(tab)), /Pravidlo.„[^“]+“ smazáno/)
  })

  it('know no rule of another customer', async () => {
    let rule = await aRule()
    let { id } = await aCustomer()
    let answer = await app.browser.get(RECURRENCE.rule.href({ id, planId: rule.planId }))
    assert.notEqual(answer.status, 200)
  })
})

describe('an invoice on the page of its customer', () => {
  it('leads to a rule after it, but not while it is a draft', async () => {
    let { id } = await aCustomer()
    let waiting = await app.repository.createDraft(draft({ customerId: id }), EDITOR)
    let invoice = await anIssued(id)
    let html = await app.page(routes.customers.detail.href({ id }))

    assert.ok(html.includes(RECURRENCE.fromInvoice.href({ id, invoiceId: invoice.id })))
    assert.ok(!html.includes(RECURRENCE.fromInvoice.href({ id, invoiceId: waiting.id })))
  })
})
