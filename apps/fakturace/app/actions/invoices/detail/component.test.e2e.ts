import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { WRITE_FAILED } from '@vednemesicnik/ui/public/page-change.ts'
import type { Page } from 'playwright'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { today } from '../../../domain/dates.ts'
import { invoiceState } from '../../../domain/invoice.ts'
import { namedAuthor, type Person } from '../../../domain/person.ts'
import { startTestPages, type TestPages } from '../../../test-page.server.ts'
import { routes } from '../../../routes.ts'
import { invoiceActions } from '../../../ui/invoice-actions.ts'

/**
 * Where Back leads out of the doklad.
 *
 * Invisible to `router.fetch`: the server answers `303` to the doklad whether or not the form
 * asked for anything, and what differs is the entry the browser opened for the POST.
 * `component.test.tsx` pins the attribute into the markup — this pins what the runtime does
 * with it, which is the only reason it is there.
 *
 * Beside the screen it drives, per `AGENTS.md`: `app/router.test.e2e.ts` drives the composed
 * stack, this drives one page of it.
 *
 * **The scroll is asserted too**, in the second check, because it is the same fact: an act that
 * answers the doklad repaints the screen the reader is standing on, so it neither writes a new
 * entry nor takes them to the top of it. `data-rmx-reset-scroll="false"` is what asks for that.
 */

/** Put on `window` before the act. Its survival says the document was never swapped. */
const MARKER = 'the same document'

/** Who issues the invoice a check makes for itself. Nobody in `people` behind it, so no signature. */
let app: TestPages
/** Who drafts and issues what the checks write themselves. */
let issuer: Person
/** A settled invoice, whose menu carries an act that posts and answers the doklad. */
let paidInvoiceId: string
/**
 * One whose **row** offers the payment dialog, which only a merely sent invoice does: once it
 * is overdue the row asks for a reminder instead, and the list journey needs the dialog.
 */
let sentInvoiceId: string
/**
 * One unpaid invoice offering the payment question on the doklad.
 *
 * One is enough for the checks that write nothing, a way out and a refused act. The journey that
 * *does* write a payment is the list's, and it has `sentInvoiceId` to itself.
 */
let payableInvoiceId: string
/** A second one, because the repeat check **writes a payment** to it. */
let repeatableInvoiceId: string
/**
 * A third, for *Vystavit opravný doklad*, which **issues a document**.
 *
 * Not one of those above: the act leaves the invoice it corrects untouched, but it puts a
 * second doklad in the list against it, and a check built on what a fixture's screen offers
 * should not have another check's document appear beside it.
 */
let correctableInvoiceId: string
/**
 * A fourth, because the scroll check fires *Odebrat platbu* a second time.
 *
 * `paidInvoiceId` has had that act pressed by the check above, and an invoice is only settled
 * once: its menu no longer offers the act at all, which reads as a broken selector rather than
 * as two checks sharing a doklad.
 */
let returnableInvoiceId: string
/** A draft, which is the one act that leaves the screen it was confirmed on. */
let draftInvoiceId: string
/** One still being chased, which is where *Odepsat* is offered — and which the check writes off. */
let writableOffInvoiceId: string

beforeAll(async () => {
  app = await startTestPages()
  issuer = await app.repository.recordSignIn(
    'eva@vednemesicnik.test',
    'Eva Vzorová',
    Temporal.Now.instant(),
  )

  for (let summary of await app.invoices()) {
    let invoice = await app.repository.getInvoice(summary.id)
    if (invoice === null) continue

    let state = invoiceState(invoice, today())
    if (state === 'draft') draftInvoiceId ??= invoice.id

    /* Asked of the thing that draws the acts rather than of a list of states written here: what
       these checks need is a doklad whose screen offers a given question, and only
       `invoiceActions` knows which states those are. */
    let actions = invoiceActions(invoice, today(), 'detail')
    let offered = [...actions.menu.flat(), ...(actions.primary === null ? [] : [actions.primary])]
    let offers = (href: string) => offered.some((act) => act.href === href)
    /* The acts that post rather than ask are found by where they post, for the same reason. */
    let posts = (href: string) => offered.some((act) => act.post === href)

    /* The corrective document is drawn on a settled doklad, which is also where `paidInvoiceId`
       comes from — so the second one found goes to the check that issues one. */
    if (state === 'paid') {
      if (paidInvoiceId === undefined) paidInvoiceId = invoice.id
      else if (
        correctableInvoiceId === undefined &&
        offers(routes.invoices.creditNote.href({ id: invoice.id }))
      )
        correctableInvoiceId = invoice.id
      else if (posts(routes.invoices.markUnpaid.href({ id: invoice.id })))
        returnableInvoiceId ??= invoice.id
    }

    if (offers(routes.invoices.askWriteOff.href({ id: invoice.id }))) {
      writableOffInvoiceId ??= invoice.id
      continue
    }

    if (invoice.payments.length > 0) continue

    /* Taken before the others, and taken out of their pool: the list journey writes a payment,
       and two checks acting on one invoice would depend on which of them ran first. */
    if (state === 'sent' && sentInvoiceId === undefined) {
      sentInvoiceId = invoice.id
      continue
    }

    if (offers(routes.invoices.askMarkPaid.href({ id: invoice.id }))) {
      if (payableInvoiceId === undefined) payableInvoiceId = invoice.id
      else repeatableInvoiceId ??= invoice.id
    }
  }

  if (paidInvoiceId === undefined) throw new Error('the fixtures carry no settled invoice')
  if (returnableInvoiceId === undefined)
    throw new Error('the fixtures carry too few settled invoices, and three are needed')
  if (draftInvoiceId === undefined) throw new Error('the fixtures carry no draft')
  if (sentInvoiceId === undefined)
    throw new Error('the fixtures carry no invoice that is merely sent')
  if (payableInvoiceId === undefined) throw new Error('the fixtures carry no payable invoice')
  if (repeatableInvoiceId === undefined)
    throw new Error('the fixtures carry only one payable invoice, and two are needed')
  if (correctableInvoiceId === undefined)
    throw new Error('the fixtures carry no invoice a corrective document can be issued against')
  if (writableOffInvoiceId === undefined)
    throw new Error('the fixtures carry no invoice that can be written off')

  /*
   * A filed document whose file is not where it says, which is the only way to reach the
   * failed download from here: the fixtures file nothing, so without a version the route
   * answers 404 and never gets as far as fetching. `drive-nothing-here` is a `fileId` the
   * fake service cannot resolve, so `fetchPdf` comes back not-ok exactly as a Drive outage
   * would — the failure is the service's, not a stub's.
   *
   * On `paidInvoiceId`, which the other checks only read.
   */
  let filed = await app.repository.getInvoice(paidInvoiceId)
  if (filed === null) throw new Error('the settled invoice disappeared between the two reads')

  await app.repository.recordDocumentVersion(
    paidInvoiceId,
    {
      createdBy: namedAuthor('e2e'),
      fileId: 'drive-nothing-here',
      fileName: `faktura-${filed.number}.pdf`,
      fileUrl: 'https://drive.example/nothing',
      id: 'e2e-broken-v1',
      sha256: 'a'.repeat(64),
      sizeBytes: 1000,
      snapshot: { ...filed, versions: [] },
    },
    namedAuthor(issuer.displayName),
  )
})

afterAll(() => app.close())

describe('an act fired from the doklad', () => {
  it('replaces its entry, so Back is the way out of the doklad', async (testContext) => {
    let page = await app.openPage(testContext)
    let detail = routes.invoices.detail.href({ id: paidInvoiceId })

    /* Reached by clicking rather than by `goto`, so the list is a history entry the act can
       be asked to leave alone. */
    let paid = await app.repository.getInvoice(paidInvoiceId)
    await page.goto(`${routes.invoices.index.href()}?year=${paid?.issueDate.year}`)
    await page.locator(`a[href="${detail}"]`).first().click()
    await page.waitForURL((url) => url.pathname === detail)
    await page.evaluate((marker) => Object.assign(window, { __e2eDocument: marker }), MARKER)

    /* `<summary>` rather than a role: the menu is a `<details>`, and its trigger is not a
       button to the accessibility tree. */
    await page.locator('summary', { hasText: 'Další akce' }).click()
    let act = page.locator('button', { hasText: 'Odebrat platbu' })
    await act.waitFor()
    await act.click()

    await page.getByText('Vráceno mezi nezaplacené').first().waitFor()
    assert.equal(new URL(page.url()).pathname, detail, 'the act did not answer the doklad')

    await page.goBack()

    await page.waitForURL((url) => url.pathname === routes.invoices.index.href())
    assert.equal(
      await page.evaluate(() => Reflect.get(window, '__e2eDocument') ?? null),
      MARKER,
      'the whole round trip should be one document',
    )
  })

  /*
   * The scroll half of the same fact. The window is made short rather than the doklad long,
   * and the reader is put where the act is: a press on a control they had scrolled past takes
   * the page up to that control before anything is submitted, which is the click's doing and
   * would measure itself rather than the navigation.
   */
  it('leaves the reader where the act was pressed', async (testContext) => {
    let page = await app.openPage(testContext)
    await page.setViewportSize({ height: 320, width: 1280 })
    await page.goto(routes.invoices.detail.href({ id: returnableInvoiceId }))

    await page.locator('summary', { hasText: 'Další akce' }).click()
    let act = page.locator('button', { hasText: 'Odebrat platbu' })
    await act.waitFor()

    let offset = await act.evaluate((element) => {
      window.scrollTo(0, Math.round(element.getBoundingClientRect().top + window.scrollY) - 40)
      return window.scrollY
    })
    assert.ok(offset > 0, 'the doklad did not scroll, so holding a position would prove nothing')

    let answered = page.waitForResponse(
      (response) => response.request().method() === 'POST' && response.status() === 303,
    )
    await act.click()
    await answered
    await page.waitForFunction(() => window.navigation.transition === null)

    assert.equal(await page.evaluate(() => window.scrollY), offset)
  })
})

/**
 * Opens an act's question from the doklad, wherever that screen happens to draw it.
 *
 * The state decides whether an act is the head's own button or an item in *Další akce*. The menu is
 * opened first either way: a folded `<details>` hides its items from a click.
 */
async function openTheAct(page: Page, href: string): Promise<void> {
  await page.locator('summary', { hasText: 'Další akce' }).click()
  await page.locator(`a[href="${href}"]:visible`).first().click()
  await arrivesAt(page, href)
}

/** Waits until the page of one address stands. */
async function arrivesAt(page: Page, path: string): Promise<void> {
  await page.waitForFunction(
    (pathname) => window.location.pathname === pathname && window.navigation.transition === null,
    path,
  )
}

/** The confirm of the question on screen, by its word. */
function confirm(page: Page, name: string) {
  return page.getByRole('dialog').getByRole('button', { exact: true, name })
}

describe('a question on its own address', () => {
  it('leads back to the doklad it was asked on, and writes nothing', async (testContext) => {
    let page = await app.openPage(testContext)
    let id = payableInvoiceId

    await page.goto(routes.invoices.detail.href({ id }))
    await openTheAct(page, routes.invoices.askMarkPaid.href({ id }))
    await page.getByRole('dialog').getByRole('link', { name: 'Zpět' }).click()

    await arrivesAt(page, routes.invoices.detail.href({ id }))
    assert.equal((await app.repository.getInvoice(id))?.payments.length, 0)
  })

  /*
   * The press reaches the server and its answer is lost: `route.fetch()` performs the act,
   * `maxRedirects: 0` keeps the `303` from being followed, and the abort after it is what the
   * browser sees. The money is on the document and the page has no way to know, so it says to look
   * and lets the same press be made again.
   */
  it('writes the payment once when the lost press is made again', async (testContext) => {
    let page = await app.openPage(testContext)
    let id = repeatableInvoiceId
    let question = routes.invoices.askMarkPaid.href({ id })

    let isLosing = true
    await page.route(
      (url) => url.pathname === question,
      async (route, request) => {
        if (!isLosing || request.method() !== 'POST') return await route.continue()

        await route.fetch({ maxRedirects: 0 })
        await route.abort()
      },
    )

    /* Over a list, whose page the runtime changes in place. Over the invoice the browser loads the
       page itself and says so in its own words. */
    let { issueDate, number } = (await app.repository.getInvoice(id))!
    await page.goto(`${routes.invoices.index.href()}?year=${issueDate.year}&q=${number}`)
    await page.locator(`summary[aria-label="Další akce ${number}"]:visible`).click()
    await page.locator(`a[href^="${question}"]:visible`).first().click()
    await arrivesAt(page, question)
    await confirm(page, 'Zapsat platbu').click()
    await page.getByRole('alert').getByText(WRITE_FAILED).waitFor()

    assert.equal((await app.repository.getInvoice(id))?.payments.length, 1)

    isLosing = false
    await confirm(page, 'Zapsat platbu').click()
    await arrivesAt(page, routes.invoices.index.href())

    let paid = await app.repository.getInvoice(id)
    assert.equal(paid?.payments.length, 1, 'the second press wrote the money again')
    assert.equal(paid?.history.filter((event) => event.kind === 'paid').length, 1)
  })
})

/** *Vystavit opravný doklad* opens a form of its own, and issues a new document. */
describe('the act that issues a document', () => {
  it('leaves the doklad for a screen, and lands on the document it issues', async (testContext) => {
    let page = await app.openPage(testContext)
    let id = correctableInvoiceId
    let screen = routes.invoices.creditNote.href({ id })
    let against = async () =>
      (await app.invoices()).filter((document) => document.corrects?.id === id)

    await page.goto(routes.invoices.detail.href({ id }))
    await page.locator('summary', { hasText: 'Další akce' }).click()

    await page.locator(`a[href="${screen}"]`).first().click()
    await page.waitForURL((url) => url.pathname === screen)

    /* The date is prefilled with today, so these two are the whole answer. */
    await page
      .locator('#credit-note-form select[name="reason"]')
      .selectOption('Chyba v částce nebo v položkách')
    await page.locator('#credit-note-form input[name="amount"]').fill('1 200')
    await page.locator('button[form="credit-note-form"][type="submit"]').click()
    await page.waitForURL((url) => url.pathname !== screen)

    let documents = await against()
    assert.equal(documents.length, 1, 'the press issued no corrective document')
    assert.equal(documents[0]!.total < 0, true, 'the default direction was not a decrease')
    assert.equal(
      new URL(page.url()).pathname,
      routes.invoices.detail.href({ id: documents[0]!.id }),
      'the act landed somewhere other than the document it issued',
    )
  })
})

/*
 * `7o`: *Datum splatnosti* belongs to an increase only. It is hidden by `:has()` in the form's
 * own style, which no markup check can see working — only a browser that applies the rule.
 */
describe('the direction of a corrective document', () => {
  it('shows the due date only once Zvýšit is chosen', async (testContext) => {
    let page = await app.openPage(testContext)

    await page.goto(routes.invoices.creditNote.href({ id: paidInvoiceId }))

    let dueDate = page.locator('#credit-note-form [data-due-date]')
    assert.equal(await dueDate.isVisible(), false, 'the due date shows under Snížit')

    await page.locator('label:has(input[name="direction"][value="increase"])').click()
    assert.equal(await dueDate.isVisible(), true, 'the due date stays hidden under Zvýšit')
  })
})

/** Where a confirmed act leaves the reader: on the screen the question was asked on (`10a`). */
describe('a confirmed act', () => {
  it('comes back to the list it was chosen from, filter and all', async (testContext) => {
    let page = await app.openPage(testContext)
    let sent = await app.repository.getInvoice(sentInvoiceId)
    let list = `${routes.invoices.index.href()}?year=${sent?.issueDate.year}&status=unpaid`
    let question = routes.invoices.askMarkPaid.href({ id: sentInvoiceId })

    await page.goto(list)
    await page.evaluate((marker) => Object.assign(window, { __e2eDocument: marker }), MARKER)

    await page.locator(`a[href^="${question}"]:visible`).click()
    await arrivesAt(page, question)
    await confirm(page, 'Zapsat platbu').click()
    await arrivesAt(page, routes.invoices.index.href())

    assert.equal((await app.repository.getInvoice(sentInvoiceId))?.payments.length, 1)
    assert.ok(page.url().endsWith(list), 'the act lost the filter of the list')
    assert.equal(
      await page.evaluate(() => Reflect.get(window, '__e2eDocument') ?? null),
      MARKER,
      'the round trip should be one document',
    )
  })

  /* The screen the question was asked on is gone by the time the act answers. */
  it('lands on the list when the doklad it stood on has just been deleted', async (testContext) => {
    let page = await app.openPage(testContext)

    await page.goto(routes.invoices.detail.href({ id: draftInvoiceId }))
    await openTheAct(page, routes.invoices.askDiscard.href({ id: draftInvoiceId }))
    await confirm(page, 'Smazat koncept').click()
    await arrivesAt(page, routes.invoices.index.href())

    await page.getByText('smazán').first().waitFor()
    assert.equal(await app.repository.getInvoice(draftInvoiceId), null, 'the draft is still there')
  })

  it('keeps what was typed when it is refused, with the caret at the field', async (testContext) => {
    let page = await app.openPage(testContext)
    let id = payableInvoiceId

    await page.goto(routes.invoices.detail.href({ id }))
    await openTheAct(page, routes.invoices.askMarkPaid.href({ id }))

    let paidOn = today().subtract({ days: 3 }).toString()
    await page.locator('input[name="paidOn"]').fill(paidOn)
    /* "Jiná částka" with nothing in the box: the one refusal this question can produce without
       the browser catching it first — the date is prefilled and `required`. */
    await page.getByText('Jiná částka').click()
    await confirm(page, 'Zapsat platbu').click()

    await page.getByText('Zadejte částku vyšší než 0 Kč.').waitFor()
    await page.locator('input[name="amount"]:focus').waitFor()

    assert.equal((await app.repository.getInvoice(id))?.payments.length, 0)
    assert.equal(await page.locator('input[name="paidOn"]').inputValue(), paidOn)
  })

  /*
   * `7e`'s reason is a choice and a box that are one value, and the refusal only the form can make
   * — *Jiný důvod* with nothing typed — comes back with the choice still made. The second press is
   * the whole act: the typed text is what the history keeps, never the words *Jiný důvod*.
   */
  it('keeps Jiný důvod chosen when its box is refused, and writes the typed reason', async (testContext) => {
    let page = await app.openPage(testContext)
    let id = writableOffInvoiceId

    await page.goto(routes.invoices.detail.href({ id }))
    await openTheAct(page, routes.invoices.askWriteOff.href({ id }))

    await page.locator('select[name="reason"]').selectOption('Jiný důvod')
    await confirm(page, 'Odepsat').click()

    await page.getByText('Napište vlastní důvod odpisu.').waitFor()
    await page.locator('input[name="customReason"]:focus').waitFor()
    assert.equal(await page.locator('select[name="reason"]').inputValue(), 'Jiný důvod')
    assert.equal((await app.repository.getInvoice(id))?.writeOff, null)

    await page.locator('input[name="customReason"]').fill('škola zanikla')
    await confirm(page, 'Odepsat').click()

    await page.getByText(/Odepsáno jako nedobytné — .+, škola zanikla/).waitFor()
    await page.getByText('Pohledávka je odepsaná jako nedobytná').waitFor()
    assert.equal((await app.repository.getInvoice(id))?.writeOff?.reason, 'škola zanikla')
  })

  /* `7f`: money that came after all is one fact, so the payment is the whole act and the
     write-off's band has to leave the screen with it. */
  it('takes the write-off away when a payment is written on it', async (testContext) => {
    let page = await app.openPage(testContext)
    /* Its own invoice, because the fixtures carry one that offers *Odepsat* and its check writes
       it off. The store writes off anything unsettled, whatever the menu offers. */
    let copy = await app.repository.duplicateInvoice(paidInvoiceId, issuer)
    let { id } = await app.repository.issueInvoice(copy.id, issuer)
    await app.repository.writeOff(
      id,
      { actKey: null, on: today(), reason: 'Odběratel v likvidaci / insolvenci' },
      namedAuthor('Eva Vzorová'),
    )

    await page.goto(routes.invoices.detail.href({ id }))
    await page.getByText('Pokud peníze přijdou, zapište platbu a odpis se sám vrátí.').waitFor()
    await openTheAct(page, routes.invoices.askMarkPaid.href({ id }))
    await confirm(page, 'Zapsat platbu').click()

    await page.getByText(/Vrácen odpis — /).waitFor()
    await page.getByText('Pohledávka je odepsaná jako nedobytná').waitFor({ state: 'detached' })
    assert.equal((await app.repository.getInvoice(id))?.writeOff, null)
  })
})

/**
 * The note repainted where it stands, which is the half `router.fetch` cannot see: the region
 * changed, the document did not, and the address did not move.
 */
describe('the internal note on the doklad', () => {
  it('shows what was written without leaving the doklad', async (testContext) => {
    let page = await app.openPage(testContext)
    let detail = routes.invoices.detail.href({ id: paidInvoiceId })
    await app.repository.setInternalNote(paidInvoiceId, '', namedAuthor('Marek Vzorový'))

    await page.goto(detail)
    await page.evaluate((marker) => Object.assign(window, { __e2eDocument: marker }), MARKER)

    await page.getByRole('button', { name: 'Přidat interní poznámku' }).click()
    await page.locator('textarea[name="internalNote"]').fill('Volat Vzorové, platí až po komisi')
    await page.getByRole('button', { name: 'Hotovo' }).click()

    await page.getByRole('button', { name: 'Upravit interní poznámku' }).waitFor()
    await page.getByRole('main').getByText('Volat Vzorové, platí až po komisi').first().waitFor()
    assert.equal(new URL(page.url()).pathname, detail, 'the save moved the address')
    assert.equal(
      await page.evaluate(() => Reflect.get(window, '__e2eDocument') ?? null),
      MARKER,
      'the page was thrown away for one sentence',
    )
  })
})

/**
 * One payment corrected from its row in the totals, and one taken back from the foot of its
 * question, whose word sends the same form to another address (`formaction`).
 */
describe('one payment corrected on its own', () => {
  /* Its own invoice per check, settled in two instalments: both checks write. */
  async function paidInTwo() {
    let copy = await app.repository.duplicateInvoice(paidInvoiceId, issuer)
    let issued = await app.repository.issueInvoice(copy.id, issuer)
    let half = Math.floor(issued.total / 2)
    await app.repository.recordPayment(
      issued.id,
      { actKey: null, amount: half, method: 'bank', on: today().subtract({ days: 10 }) },
      namedAuthor('Eva Vzorová'),
    )
    let paid = await app.repository.recordPayment(
      issued.id,
      { actKey: null, amount: issued.total - half, method: 'cash', on: today() },
      namedAuthor('Eva Vzorová'),
    )
    let [first, second] = paid.payments
    assert.ok(first !== undefined && second !== undefined)

    return { first, id: paid.id, second }
  }

  it('rewrites the second instalment from its date and leaves the first', async (testContext) => {
    let page = await app.openPage(testContext)
    let { first, id, second } = await paidInTwo()
    let moved = today().subtract({ days: 3 })

    await page.goto(routes.invoices.detail.href({ id }))
    let question = routes.invoices.askEditPayment.href({ id, paymentId: second.id })
    await page.locator(`a[href^="${question}"]`).click()
    await arrivesAt(page, question)
    await page.locator('input[name="paidOn"]').fill(moved.toString())
    await confirm(page, 'Uložit změny').click()

    await page.getByText(/Upravena platba .+ — datum /).waitFor()
    let stored = await app.repository.getInvoice(id)
    assert.deepEqual(stored?.payments[0], first, 'the other instalment moved')
    assert.equal(stored?.payments[1]?.on.toString(), moved.toString())
  })

  it('takes one instalment back from the word at the foot of its question', async (testContext) => {
    let page = await app.openPage(testContext)
    let { first, id, second } = await paidInTwo()
    let faults: string[] = []
    page.on('pageerror', (error) => faults.push(String(error)))
    page.on('console', (message) => {
      if (message.type() === 'error') faults.push(message.text())
    })

    await page.goto(routes.invoices.detail.href({ id }))
    let question = routes.invoices.askEditPayment.href({ id, paymentId: first.id })
    await page.locator(`a[href^="${question}"]`).click()
    await arrivesAt(page, question)
    await page.locator(`button[formaction*="/payments/${first.id}/remove"]`).click()

    await page.getByText(/Odebrána platba .+ — převodem/).waitFor()
    assert.deepEqual((await app.repository.getInvoice(id))?.payments, [second])
    /* The question's address went with the payment, so nothing may ask for it again. */
    await page.waitForLoadState('networkidle')
    assert.deepEqual(faults, [], 'something failed on the way back to the doklad')
  })
})

/*
 * `5d`: *„Tisk se nikdy nepovažuje za doručení sám o sobě; doručení potvrzuje člověk."* The band
 * after printing waits, and its one press records the handover — which the tag and the band then
 * say without the page being reloaded by hand.
 */
describe('paper waiting for its handover', () => {
  it('records Předáno osobně from the band, and the band gives way to the tag’s own line', async (testContext) => {
    let source = await app.repository.getInvoice(paidInvoiceId)
    assert.ok(source, 'the settled fixture is gone')

    let draft = await app.repository.createDraft(
      {
        customer: source.customer,
        customerId: source.customerId,
        delivery: 'print',
        deliveryEmail: source.deliveryEmail,
        dueDate: today().add({ days: 14 }),
        issueDate: today(),
        items: source.items,
        note: '',
        orderNumber: '',
        payment: 'bank',
        rounding: source.rounding,
      },
      issuer,
    )
    await app.repository.issueInvoice(draft.id, issuer)
    await app.repository.recordPrinted(draft.id, today())

    let page = await app.openPage(testContext)
    await page.goto(routes.invoices.detail.href({ id: draft.id }))
    await page.getByText('Předání dokladu není zaznamenané').waitFor()

    await page.locator('button', { hasText: /^Předáno osobně$/ }).click()

    /* The band going is the answer arriving; the tag's line is matched exactly, because a loose
       match would find the button's own *Předáno osobně* before anything was sent. */
    await page.getByText('Předání dokladu není zaznamenané').waitFor({ state: 'detached' })
    assert.equal(
      await page.getByText(/^předáno osobně \d/).count(),
      1,
      'the tag does not say how it went',
    )
    assert.equal((await app.repository.getInvoice(draft.id))?.sentVia, 'in-person')
  })
})

/** A failed download answers with the doklad, which says so and leads back to the file. */
describe('a download that failed', () => {
  it('says so on the doklad, with a way to try again', async (testContext) => {
    let page = await app.openPage(testContext)
    let file = routes.invoices.document.href({ id: paidInvoiceId })
    let detail = routes.invoices.detail.href({ id: paidInvoiceId })

    await page.goto(file)
    await page.waitForURL((url) => url.pathname === detail)

    let retry = page.locator('[data-callout]').getByRole('link', { name: 'Zkusit znovu' })
    assert.equal(await retry.getAttribute('href'), file)

    /* The file handed over at last never redraws the page, so the message has a way out of its
       own, the same page once more. */
    await page.locator('[data-callout]').getByRole('link', { name: 'Zavřít' }).click()
    await retry.waitFor({ state: 'detached' })
    assert.equal(new URL(page.url()).pathname, detail)
  })
})
