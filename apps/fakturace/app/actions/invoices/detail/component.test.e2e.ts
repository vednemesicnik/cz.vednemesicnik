import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { Page } from 'playwright'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { now, today } from '../../../domain/dates.ts'
import { invoiceState } from '../../../domain/invoice.ts'
import { namedAuthor, type Person } from '../../../domain/person.ts'
import { startTestPages, type TestPages } from '../../../test-page.server.ts'
import { routes } from '../../../routes.ts'
import { invoiceActions } from '../../../ui/invoice-actions.ts'
import { ACT_UNANSWERED, QUESTION_UNREACHABLE } from '../../../ui/public/question.ts'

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
 * One is enough for all four checks below and they may run in any order: a way out writes
 * nothing, and a refused act is refused. The journey that *does* write a payment is the list's,
 * and it has `sentInvoiceId` to itself.
 */
let payableInvoiceId: string
/**
 * A second one, because the state-refusal check **cancels it** behind an open card.
 *
 * That is a write, and the four checks sharing `payableInvoiceId` are built on none of them
 * writing anything — a cancelled doklad would take the payment question off its own menu.
 */
let refusableInvoiceId: string
/**
 * A third, because the repeat check **writes a payment** to it.
 *
 * It cannot borrow `payableInvoiceId` for the same reason `refusableInvoiceId` cannot: the four
 * checks sharing that one are built on none of them writing, and a settled doklad offers no
 * payment question at all.
 */
let repeatableInvoiceId: string
/**
 * A fourth, for *Vystavit opravný doklad*, which **issues a document**.
 *
 * Not one of the three above: the act leaves the invoice it corrects untouched, but it puts a
 * second doklad in the list against it, and a check built on what a fixture's screen offers
 * should not have another check's document appear beside it.
 */
let correctableInvoiceId: string
/**
 * A fifth, because the scroll check fires *Vrátit mezi nezaplacené* a second time.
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

  for (let summary of await app.repository.listInvoices(now().year)) {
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
      else if (refusableInvoiceId === undefined) refusableInvoiceId = invoice.id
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
  if (refusableInvoiceId === undefined)
    throw new Error('the fixtures carry only one payable invoice, and three are needed')
  if (repeatableInvoiceId === undefined)
    throw new Error('the fixtures carry only two payable invoices, and three are needed')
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

/**
 * Waits until the stack holds `entries` of them and the reader stands on `index`.
 *
 * A dialog's history moves without the address moving: a replacement and the step back after
 * it both end on the doklad, so waiting for the URL returns while the second one is still in
 * the air. Pressing *Zpět* into a stack that is still settling reads an entry that is about to
 * be replaced underneath it, which looks exactly like the rule not holding.
 *
 * It is also where the claim itself lives. `10a` describes each of these journeys as a stack
 * and a position in it, and that is what is checked here; the *Zpět* and *Vpřed* below are what
 * the stack means to somebody pressing the buttons.
 */
async function historySettles(page: Page, entries: number, index: number): Promise<void> {
  await page.waitForFunction(
    ([count, current]) =>
      window.navigation.entries().length === count &&
      window.navigation.currentEntry?.index === current,
    [entries, index],
  )
}

describe('an act fired from the doklad', () => {
  it('replaces its entry, so Back is the way out of the doklad', async (testContext) => {
    let page = await app.openPage(testContext)
    let detail = routes.invoices.detail.href({ id: paidInvoiceId })

    /* Reached by clicking rather than by `goto`, so the list is a history entry the act can
       be asked to leave alone. */
    await page.goto(routes.invoices.index.href())
    await page.locator(`a[href="${detail}"]`).first().click()
    await page.waitForURL((url) => url.pathname === detail)
    await page.evaluate((marker) => Object.assign(window, { __e2eDocument: marker }), MARKER)

    /* `<summary>` rather than a role: the menu is a `<details>`, and its trigger is not a
       button to the accessibility tree. */
    await page.locator('summary', { hasText: 'Další akce' }).click()
    let act = page.locator('button', { hasText: 'Vrátit mezi nezaplacené' })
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
    let act = page.locator('button', { hasText: 'Vrátit mezi nezaplacené' })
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
 * The state decides whether an act is the head's own button or an item in *Další akce*, and the
 * checks below are about the card rather than about which of the two a fixture landed on. The
 * menu is opened first either way: a folded `<details>` hides its items from a click.
 */
async function openTheAct(page: Page, href: string): Promise<void> {
  await page.locator('summary', { hasText: 'Další akce' }).click()
  await page.locator(`a[data-ask][href="${href}"]`).first().click()
  await page.locator('dialog[open]').waitFor()
}

/** Waits until no card is open, which is the one thing every way out has to end in. */
async function cardCloses(page: Page): Promise<void> {
  await page.waitForFunction(() => document.querySelector('dialog[open]') === null)
}

/**
 * What the card does to the address and to the history, which is nothing.
 *
 * `10a` (90 Adresy a routování), since 2 Sep 2026: *„karta nepřidává nic, protože není adresa:
 * otevře se tam, kde člověk stojí, a zavře se, aniž se historie dotkla."* No unit test can see
 * it — `router.fetch` has no history at all — and it is the whole of what this issue changed.
 */
describe('a question asked where the reader stands', () => {
  it('opens the card without moving the address or growing the stack', async (testContext) => {
    let page = await app.openPage(testContext)
    let detail = routes.invoices.detail.href({ id: payableInvoiceId })

    await page.goto(routes.invoices.index.href())
    await page.locator(`a[href="${detail}"]`).first().click()
    await page.waitForURL((url) => url.pathname === detail)
    await historySettles(page, 2, 1)

    await openTheAct(page, routes.invoices.askMarkPaid.href({ id: payableInvoiceId }))

    assert.equal(page.url().endsWith(detail), true, 'opening the card moved the address')
    await historySettles(page, 2, 1)

    await page.locator('dialog[open] [data-close]').click()
    await cardCloses(page)

    assert.equal(page.url().endsWith(detail), true, 'closing the card moved the address')
    await historySettles(page, 2, 1)
  })

  /*
   * *„Esc je druhá cesta ven — jedno chování, jeden kus kódu"* (`Navigace a hlášky → Dialog`).
   * The console is half the claim: until the card stopped being an address, every close threw
   * an uncaught exception, because cancelling the navigate event did not stop the runtime from
   * intercepting it.
   */
  it('closes by the key exactly as by the button, and neither throws', async (testContext) => {
    let page = await app.openPage(testContext)
    let detail = routes.invoices.detail.href({ id: payableInvoiceId })
    let faults: string[] = []
    page.on('pageerror', (error) => faults.push(String(error)))
    page.on('console', (message) => {
      if (message.type() === 'error') faults.push(message.text())
    })

    await page.goto(detail)

    for (let close of ['button', 'key'] as const) {
      await openTheAct(page, routes.invoices.askMarkPaid.href({ id: payableInvoiceId }))

      if (close === 'button') await page.locator('dialog[open] [data-close]').click()
      else await page.keyboard.press('Escape')

      await cardCloses(page)
      await historySettles(page, 1, 0)
    }

    assert.equal(
      (await app.repository.getInvoice(payableInvoiceId))?.payments.length,
      0,
      'a way out wrote a payment',
    )
    assert.deepEqual(faults, [], 'closing the card put something in the console')
  })

  /*
   * `Řádek tabulky → Menu řádku` gives the menu's own Escape the same target — *„Escape returns
   * focus to the trigger the menu was opened from"* — and an act chosen there is a menu the
   * card folded on the way in. Focus on the item would be focus on nothing at all.
   */
  it('hands focus to the menu an act was chosen in, not to the item inside it', async (testContext) => {
    let page = await app.openPage(testContext)
    let act = routes.invoices.askCancel.href({ id: payableInvoiceId })

    await page.goto(routes.invoices.detail.href({ id: payableInvoiceId }))
    await openTheAct(page, act)

    await page.keyboard.press('Escape')
    await cardCloses(page)

    /* Focus passes through two owners before this one: the card's own *Zpět*, for a frame after
       the `<dialog>` has closed, and then `<body>`, because the item the card was opened from
       sits in a menu that folded. A read taken on the way reports one of those, so the wait is
       for where it ends. */
    await page
      .locator(`details[data-menu]:not([open]):has(a[data-ask][href="${act}"]) > summary:focus`)
      .waitFor()
  })
})

/**
 * What the screen says when the question never gets there.
 *
 * `9g`, in the note *První natažení karty*: *„když otázka nedorazí, karta se neotevře a hláška se
 * kreslí tam, kde člověk zůstal stát — banner na té obrazovce, ne prázdná karta a ne celá
 * stránka."* Invisible to `router.fetch`, which never asks for the card at all: what is being
 * checked is what the browser does with a fetch that dies, and that the screen it dies on is
 * still the screen.
 */
describe('a question that never arrives', () => {
  it('draws the banner where the reader stood, opens no card, and clears on the next try', async (testContext) => {
    let page = await app.openPage(testContext)
    let detail = routes.invoices.detail.href({ id: payableInvoiceId })
    let act = routes.invoices.askMarkPaid.href({ id: payableInvoiceId })

    let faults: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') faults.push(message.text())
    })

    /* A flag rather than an unroute, so the second attempt is the same route reaching the same
       server — what changes between the two is the network and nothing about the app. */
    let refusing = true
    await page.route(
      (url) => url.searchParams.has('card'),
      (route) => (refusing ? route.abort() : route.continue()),
    )

    await page.goto(detail)
    await page.locator('summary', { hasText: 'Další akce' }).click()
    await page.locator(`a[data-ask][href="${act}"]`).first().click()

    let banner = page.locator('[data-screen-banner]')
    await banner.waitFor({ state: 'visible' })

    assert.equal(await banner.textContent(), QUESTION_UNREACHABLE)
    assert.equal(await page.locator('dialog[open]').count(), 0, 'the card opened on nothing')
    assert.equal(new URL(page.url()).pathname, detail, 'the failed act moved the address')
    assert.ok(
      faults.some((fault) => fault.includes('Question card:')),
      'the failure left nothing in the console for us',
    )

    refusing = false
    await openTheAct(page, act)

    /* The banner belongs to the last answer the screen got, so the attempt that succeeds is what
       takes it away — not the card closing, and not a timer. */
    await banner.waitFor({ state: 'hidden' })
  })
})

/**
 * The two things a card says about the act it is asking, and the places it says them from.
 *
 * `9g`, *Potvrzení bez odpovědi*, since 11 Sep 2026. Invisible to `router.fetch` in both
 * directions: one of them is a POST that never comes back, and the other is a sentence the
 * server does draw but which only a browser can be asked to announce — what is checked there is
 * that it lands in a region the page was already carrying, because one that arrives together
 * with its text is read out unreliably.
 */
describe('an act that gets no answer', () => {
  it('says so above the footer, keeps what was typed, and leaves the confirm pressable', async (testContext) => {
    let page = await app.openPage(testContext)
    let id = payableInvoiceId

    let faults: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') faults.push(message.text())
    })

    /* Only the decision: the same address carries the card's own `GET`, and aborting that one
       would keep the card from opening at all. */
    let refusing = true
    await page.route(
      (url) => url.searchParams.has('card'),
      (route, request) =>
        refusing && request.method() === 'POST' ? route.abort() : route.continue(),
    )

    await page.goto(routes.invoices.detail.href({ id }))
    await openTheAct(page, routes.invoices.askMarkPaid.href({ id: id ?? '' }))
    await page.locator('dialog[open] input[name="amountChoice"][value="other"]').check()
    await page.locator('dialog[open] input[name="amount"]').fill('1 000')

    let message = page.locator('dialog[open] [role="alert"] [data-card-message]')
    assert.equal(await message.count(), 1, 'the card had nowhere to say it before it had to')
    assert.equal(await message.isVisible(), false, 'the card spoke before anything happened')

    let confirm = page.locator('dialog[open] form[data-decision] button[type="submit"]')
    await confirm.click()
    await message.waitFor({ state: 'visible' })

    assert.equal(await message.textContent(), ACT_UNANSWERED)
    assert.equal(await page.locator('dialog[open]').count(), 1, 'the card went away with the act')
    assert.equal(
      await page.locator('dialog[open] input[name="amount"]').inputValue(),
      '1 000',
      'the failure took what was typed with it',
    )
    /* The opposite of a refusal from the state, where the question is dead and the confirm goes
       with it: this press can be made again, which is what the check below relies on. */
    assert.equal(await confirm.count(), 1, 'the press that got no answer lost its button')
    assert.equal((await app.repository.getInvoice(id ?? ''))?.payments.length, 0)
    assert.ok(
      faults.some((fault) => fault.includes('Question decision:')),
      'the failure left nothing in the console for us',
    )

    /* It goes down with the card rather than lingering for the next one: the sentence is about
       one press, and a card opened later was never pressed. */
    refusing = false
    await page.keyboard.press('Escape')
    await cardCloses(page)
    await openTheAct(page, routes.invoices.askMarkPaid.href({ id: id ?? '' }))
    assert.equal(await message.isVisible(), false, 'the next card opened still saying it')
  })

  /*
   * The reason the sentence above may advise a second press at all.
   *
   * **The staging is the whole test, and `route.abort()` alone would not do it.** Aborting
   * throws the request away before it is sent, which is the case where nothing was written —
   * the second press would then be the only one and a store with no guard at all would pass.
   * So the request is *performed* and its answer discarded: `route.fetch()` puts the act
   * through to the server, `maxRedirects: 0` keeps the `303` from being followed, and the abort
   * after it is what the browser sees. That is the issue exactly — the money is on the document
   * and the card has no way to know.
   */
  it('writes the payment once when the lost press is made again', async (testContext) => {
    let page = await app.openPage(testContext)
    let id = repeatableInvoiceId

    let losing = true
    await page.route(
      (url) => url.searchParams.has('card'),
      async (route, request) => {
        if (!losing || request.method() !== 'POST') return await route.continue()

        await route.fetch({ maxRedirects: 0 })
        await route.abort()
      },
    )

    await page.goto(routes.invoices.detail.href({ id }))
    await openTheAct(page, routes.invoices.askMarkPaid.href({ id: id ?? '' }))

    let confirm = page.locator('dialog[open] form[data-decision] button[type="submit"]')
    await confirm.click()
    await page.locator('dialog[open] [role="alert"] [data-card-message]').waitFor({
      state: 'visible',
    })

    assert.equal(
      (await app.repository.getInvoice(id ?? ''))?.payments.length,
      1,
      'the lost press never reached the store, so there is no repeat to recognise',
    )

    /* The same card and therefore the same key, which is what makes this a repeat rather than a
       second payment of the same amount on the same day. */
    losing = false
    await confirm.click()
    await cardCloses(page)

    let paid = await app.repository.getInvoice(id ?? '')
    assert.equal(paid?.payments.length, 1, 'the second press wrote the money again')
    assert.equal(
      paid?.history.filter((event) => event.kind === 'paid').length,
      1,
      'the trail gained a line for a payment that never arrived',
    )
  })

  /*
   * A refusal about the doklad rather than about a field: `refuseAct` answers with the card
   * again and without its confirm, so the pressed button is gone from the replaced frame and
   * focus falls to `<body>`. `9g` gives the telling to `role="alert"` — and measurement showed that
   * a region built together with its text is not reliably read, which is why the one that
   * carries it belongs to the dialog and not to the card being replaced.
   */
  it('announces a refusal about the doklad from a region the card did not bring with it', async (testContext) => {
    let page = await app.openPage(testContext)
    let id = refusableInvoiceId

    await page.goto(routes.invoices.detail.href({ id }))
    await openTheAct(page, routes.invoices.askMarkPaid.href({ id: id ?? '' }))

    /* Both places stand empty before the answer arrives — the card's own above the footer, the
       dialog's above the question — which is the whole claim being checked. */
    let regions = page.locator('dialog[open] [role="alert"]')
    assert.equal(await regions.count(), 2, 'the card had nowhere to announce from')

    /* The doklad moves under the open card, which is exactly how this refusal happens to
       somebody: the question was true when it was asked. */
    await app.repository.cancelInvoice(id ?? '', namedAuthor('e2e'))

    /* A figure of its own rather than the card's *Celá částka*, which the answer recomputes from
       a doklad that now owes nothing — that would be refused for naming no amount, and a
       refusal about a field is the other branch entirely. */
    await page.locator('dialog[open] input[name="amountChoice"][value="other"]').check()
    await page.locator('dialog[open] input[name="amount"]').fill('100')
    await page.locator('dialog[open] form[data-decision] button[type="submit"]').click()

    /* The box inside the region: the region stands there empty and without height whatever
       happens, so what appears is the banner it holds. */
    let announced = page.locator('dialog[open] [role="alert"] > div')
    await announced.waitFor({ state: 'visible' })

    assert.match((await announced.textContent()) ?? '', /stornovaná/)
    assert.equal(await announced.count(), 1, 'the refusal was drawn twice, or not in a region')
    assert.equal(
      await page.locator('dialog[open] form[data-decision]').count(),
      0,
      'the question was dead and kept its confirm anyway',
    )
    assert.equal(await page.locator('dialog[open] [data-close]').count(), 1)
    await historySettles(page, 1, 0)
  })
})

/**
 * The menu item that stopped being a confirmation.
 *
 * `10a`, since 2 Sep 2026: a card changes a doklad that already exists, a screen issues a new
 * one. *Vystavit opravný doklad* is the only item on this menu over that line, and what the
 * move costs is exactly what no unit test can see — whether the click navigates at all.
 */
describe('the act that issues a document', () => {
  /*
   * There is no lost-press half to stage here, which is the point: a card loses an answer
   * because an island fetched it, and this form navigates — the browser either arrives or shows
   * its own error. That the key is forwarded is pinned by `credit-note-route.test.tsx`, where it
   * costs a request rather than a browser. What is left is the journey.
   */
  it('leaves the doklad for a screen, and lands on the document it issues', async (testContext) => {
    let page = await app.openPage(testContext)
    let id = correctableInvoiceId
    let screen = routes.invoices.creditNote.href({ id })
    let against = async () =>
      (await app.repository.listInvoices(today().year)).filter(
        (document) => document.corrects?.id === id,
      )

    await page.goto(routes.invoices.detail.href({ id }))
    await page.locator('summary', { hasText: 'Další akce' }).click()

    let item = page.locator(`a[href="${screen}"]`).first()
    assert.equal(
      await item.getAttribute('data-ask'),
      null,
      'the item still promises a card, so the island will swallow the navigation',
    )

    await item.click()
    await page.waitForURL((url) => url.pathname === screen)
    assert.equal(await page.locator('dialog[open]').count(), 0, 'a card opened over the screen')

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

/**
 * Where a confirmed act leaves the reader.
 *
 * `10a`, *Rozhoduje adresa odpovědi*: an act that answers the address the reader is standing on
 * repaints that place and adds nothing to history; one whose screen has just ceased to exist
 * has to navigate, and does it with `replace`. Both halves are here, because the rule is one
 * sentence and the two outcomes look nothing alike.
 */
describe('an act confirmed in the card', () => {
  it('repaints the list it was chosen from, filter and all, without navigating', async (testContext) => {
    let page = await app.openPage(testContext)
    let list = `${routes.invoices.index.href()}?year=${today().year}&status=unpaid`

    /* The act is fetched once: the answer is stashed for the repaint that follows it, so a
       second POST would mean the card asked the server twice for one decision. */
    let posts = 0
    page.on('request', (request) => {
      if (request.method() === 'POST') posts++
    })

    await page.goto(list)
    await page.evaluate((marker) => Object.assign(window, { __e2eDocument: marker }), MARKER)

    await page
      .locator(`a[data-ask][href="${routes.invoices.askMarkPaid.href({ id: sentInvoiceId })}"]`)
      .click()
    await page.locator('dialog[open]').waitFor()

    await page.getByRole('button', { name: 'Označit zaplacenou' }).click()
    await cardCloses(page)

    assert.equal(
      (await app.repository.getInvoice(sentInvoiceId))?.payments.length,
      1,
      'the payment was not written',
    )
    assert.equal(posts, 1, 'the act was posted more than once')
    assert.equal(page.url().endsWith(list), true, 'the act carried the reader off the list')
    await historySettles(page, 1, 0)
    assert.equal(
      await page.evaluate(() => Reflect.get(window, '__e2eDocument') ?? null),
      MARKER,
      'the act swapped the document instead of repainting the row',
    )
  })

  /*
   * *Smazat koncept* is the one act whose screen is gone by the time it answers, so it is the
   * one that navigates — with `replace`, so history never offers a doklad that no longer
   * exists. The toast is the other half: a flash spent on a response nobody rendered would
   * leave the list saying nothing about the row that disappeared.
   */
  it('lands on the list when the screen it stood on has just been deleted', async (testContext) => {
    let page = await app.openPage(testContext)

    await page.goto(routes.invoices.detail.href({ id: draftInvoiceId }))
    await historySettles(page, 1, 0)

    await openTheAct(page, routes.invoices.askDiscard.href({ id: draftInvoiceId }))

    await page.getByRole('button', { name: 'Smazat' }).click()
    await page.waitForFunction(
      (list) => window.location.pathname === list,
      routes.invoices.index.href(),
    )

    await page.getByText('smazán').first().waitFor()
    assert.equal(await app.repository.getInvoice(draftInvoiceId), null, 'the draft is still there')
    await historySettles(page, 1, 0)
  })

  /*
   * `9g`, since 2 Sep 2026: *„odmítnutí se kreslí uvnitř karty"*. The card holds no history
   * entry to walk back out of, so a whole page of apology would take the date, the amount and
   * the note with it — the one regression this change could have introduced.
   */
  it('leaves the card standing with what was typed when the act is refused', async (testContext) => {
    let page = await app.openPage(testContext)
    let id = payableInvoiceId

    await page.goto(routes.invoices.detail.href({ id }))
    await openTheAct(page, routes.invoices.askMarkPaid.href({ id: id ?? '' }))

    let paidOn = today().subtract({ days: 3 }).toString()
    await page.locator('dialog[open] input[name="paidOn"]').fill(paidOn)
    /* "Jiná částka" with nothing in the box: the one refusal this question can produce without
       the browser catching it first — the date is prefilled and `required`. */
    await page.locator('dialog[open] input[name="amountChoice"][value="other"]').check()
    await page.getByRole('button', { name: 'Označit zaplacenou' }).click()

    await page.getByText('Zadejte částku platby').waitFor()

    /*
     * `9g`, of a refusal that names a control: *„fokus jde na to pole."* The card was already
     * open when the answer arrived, so the `autofocus` the server draws — which is what does
     * this on the question's own page — is never processed, and only a browser can say the
     * island moved focus instead.
     */
    await page.locator('dialog[open] input[name="amount"]:focus').waitFor()

    assert.equal((await app.repository.getInvoice(id ?? ''))?.payments.length, 0)
    assert.equal(
      await page.locator('dialog[open] input[name="paidOn"]').inputValue(),
      paidOn,
      'the refusal took what was typed with it',
    )
    await historySettles(page, 1, 0)
  })

  /*
   * `7e`'s reason is a choice and a box that are one value, and the refusal only the form can make
   * — *Jiný důvod* with nothing typed — has to come back into the card with the choice still made.
   * The second press is the whole act: the typed text is what the history keeps, never the words
   * *Jiný důvod*.
   */
  it('keeps Jiný důvod chosen when its box is refused, and writes the typed reason', async (testContext) => {
    let page = await app.openPage(testContext)
    let id = writableOffInvoiceId

    await page.goto(routes.invoices.detail.href({ id }))
    await openTheAct(page, routes.invoices.askWriteOff.href({ id }))

    await page.locator('dialog[open] select[name="reason"]').selectOption('Jiný důvod')
    await page.getByRole('button', { name: 'Odepsat' }).click()

    await page.getByText('Napište vlastní důvod').waitFor()
    await page.locator('dialog[open] input[name="customReason"]:focus').waitFor()
    assert.equal(
      await page.locator('dialog[open] select[name="reason"]').inputValue(),
      'Jiný důvod',
      'the refusal took the choice with it',
    )
    assert.equal((await app.repository.getInvoice(id))?.writeOff, null)

    await page.locator('dialog[open] input[name="customReason"]').fill('škola zanikla')
    await page.getByRole('button', { name: 'Odepsat' }).click()
    await cardCloses(page)

    let written = await app.repository.getInvoice(id)
    assert.equal(written?.writeOff?.reason, 'škola zanikla')
    await page.getByText(/Odepsáno jako nedobytné — .+, škola zanikla/).waitFor()
    await page.getByText('Pohledávka je odepsaná jako nedobytná').waitFor()
  })

  /* `7f`: money that came after all is one fact, so the payment is the whole act and the card
     it answers has to leave the screen with the write-off. */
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
    await page.getByRole('button', { name: 'Označit zaplacenou' }).click()
    await cardCloses(page)

    assert.equal((await app.repository.getInvoice(id))?.writeOff, null)
    await page.getByText(/Vrácen odpis — /).waitFor()
    await page.getByText('Pohledávka je odepsaná jako nedobytná').waitFor({ state: 'detached' })
  })
})

/**
 * The note repainted where it stands, which is the half `router.fetch` cannot see.
 *
 * The server draws the sentence once and the frame asks for it again — so what has to be
 * true in a browser is that the region changed, the document did not, and the address did
 * not move. `component.test.tsx` pins the frame and the line into the markup; only a page
 * can say that closing the panel puts the note on the screen.
 */
describe('the internal note on the doklad', () => {
  /**
   * Delays the next read of one address, and lets every later one through.
   *
   * The fixtures answer in single-digit milliseconds, so the 300 ms the line waits for has to
   * be made rather than hoped for. Only the next one, because the page pulls its assets
   * through the same route.
   *
   * The **read**, because this address answers two: the write is a `fetch` the island makes
   * and the line reports what a frame is waiting for, which is the reload after it.
   */
  async function delayNextRead(page: Page, match: string, ms: number): Promise<void> {
    let delayed = false
    await page.route(match, async (route) => {
      if (!delayed && route.request().method() === 'GET') {
        delayed = true
        await new Promise((resolve) => setTimeout(resolve, ms))
      }
      await route.continue()
    })
  }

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
    assert.ok(
      (await page.locator('main, header').first().isVisible()) &&
        (await page.getByText('Volat Vzorové, platí až po komisi').first().isVisible()),
      'the note was written and never drawn',
    )
    assert.equal(new URL(page.url()).pathname, detail, 'the save moved the address')
    assert.equal(
      await page.evaluate(() => Reflect.get(window, '__e2eDocument') ?? null),
      MARKER,
      'the page was thrown away for one sentence',
    )
  })

  /*
   * *„Linka je horní hrana toho kusu obrazovky, který se mění."* The note is a region with an
   * address, so the mark for its wait belongs to that region and the window's line stays out
   * of it. Nothing but a browser can tell the two apart: both are `data-waiting-line`, and
   * which one lights is decided at the moment the frame resolves.
   */
  it('lights its own line rather than the window’s', async (testContext) => {
    let page = await app.openPage(testContext)
    await app.repository.setInternalNote(paidInvoiceId, '', namedAuthor('Marek Vzorový'))

    await page.goto(routes.invoices.detail.href({ id: paidInvoiceId }))
    await delayNextRead(page, `**${routes.invoices.note.href({ id: paidInvoiceId })}`, 900)

    await page.getByRole('button', { name: 'Přidat interní poznámku' }).click()
    await page.locator('textarea[name="internalNote"]').fill('Platí až po komisi')
    await page.getByRole('button', { name: 'Hotovo' }).click()

    await page.locator('[data-waiting-line^="internal-note-frame-"][data-waiting]').waitFor()
    assert.equal(
      await page.locator('[data-waiting-line=""][data-waiting]').count(),
      0,
      'the window’s line lit for a wait that belonged to one region',
    )

    await page
      .locator('[data-waiting-line^="internal-note-frame-"][data-waiting]')
      .waitFor({ state: 'detached' })
  })
})

/**
 * One payment corrected from its row in the totals, and one taken back from the foot of its card.
 *
 * What `router.fetch` cannot see: that the date in the totals opens the card over the doklad, that
 * the word at the foot sends the card's form somewhere else — the island reads the submitter's
 * `formaction` — and that the doklad repaints with the other instalment still standing.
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
    await page
      .locator(
        `a[data-ask][href="${routes.invoices.askEditPayment.href({ id, paymentId: second.id })}"]`,
      )
      .click()
    await page.locator('dialog[open]').waitFor()
    await page.locator('dialog[open] input[name="paidOn"]').fill(moved.toString())
    await page.getByRole('button', { name: 'Uložit platbu' }).click()
    await cardCloses(page)

    await page.getByText(/Upravena platba .+ — datum /).waitFor()
    let stored = await app.repository.getInvoice(id)
    assert.deepEqual(stored?.payments[0], first, 'the other instalment moved')
    assert.equal(stored?.payments[1]?.on.toString(), moved.toString())
  })

  it('takes one instalment back from the word at the foot of its card', async (testContext) => {
    let page = await app.openPage(testContext)
    let { first, id, second } = await paidInTwo()
    let faults: string[] = []
    page.on('pageerror', (error) => faults.push(String(error)))
    page.on('console', (message) => {
      if (message.type() === 'error') faults.push(message.text())
    })

    await page.goto(routes.invoices.detail.href({ id }))
    await page
      .locator(
        `a[data-ask][href="${routes.invoices.askEditPayment.href({ id, paymentId: first.id })}"]`,
      )
      .click()
    await page.locator(`dialog[open] button[formaction*="/payments/${first.id}/remove"]`).click()
    await cardCloses(page)

    await page.getByText(/Odebrána platba .+ — převodem/).waitFor()
    assert.deepEqual((await app.repository.getInvoice(id))?.payments, [second])
    /* The card's address went with the payment, so nothing may ask for it again once the doklad
       repaints. */
    await page.waitForLoadState('networkidle')
    assert.deepEqual(faults, [], 'the doklad asked again for a card whose payment is gone')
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

/**
 * The banner a failed download leaves behind, and the one thing about it no `router.fetch`
 * can see.
 *
 * `document-route.test.tsx` pins the server's half — the 303, the sentence, and that the next
 * load of the doklad is clean. What it cannot reach is the ✕, which is a script; and the ✕ is
 * precisely the departure `Navigace a hlášky → Banner` grants this banner alone, *„jako jediný má
 * křížek, protože povedené Zkusit znovu vydá soubor a stránku nepřekreslí"*. A closer that
 * quietly stopped working would leave the reader with a warning about a problem they had
 * already fixed, and nothing else in the suite would notice.
 */
describe('the banner a failed download leaves on the doklad', () => {
  it('stands there with a retry, and the ✕ takes it away', async (testContext) => {
    let page = await app.openPage(testContext)

    /* Straight at the document address, which is what the menu's *Stáhnout PDF* is: the
       failure is the route's answer, so the journey through the menu would test the menu. */
    await page.goto(routes.invoices.document.href({ id: paidInvoiceId }))
    await page.waitForURL(
      (url) => url.pathname === routes.invoices.detail.href({ id: paidInvoiceId }),
    )

    let banner = page.locator('[data-arrival-banner]')
    await banner.waitFor()

    /* The retry leads back to the address that just failed — the banner carries the only way
       out, which is the whole reason this is not a toast. */
    assert.equal(
      await banner.locator('a').getAttribute('href'),
      routes.invoices.document.href({ id: paidInvoiceId }),
    )

    await banner.locator('[data-arrival-banner-close]').click()
    await banner.waitFor({ state: 'hidden' })
  })
})
