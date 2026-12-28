import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { Page } from 'playwright'
import { createTestServer } from 'remix/node-fetch-server/test'
import { beforeAll, describe, it, type TestContext } from 'remix/test'

import { now } from './domain/dates.ts'
import { startApp, type AppHarness } from './e2e-harness.server.ts'
import { routes } from './routes.ts'

/**
 * What the rest of the suite cannot see.
 *
 * Every other test here calls `router.fetch` and reads the `Response`. That answers whether
 * the server did the right thing, and says nothing about whether the browser showed it —
 * `run()` intercepts every same-origin link and form, so between a correct response and a
 * correct screen there is a whole runtime nobody was asserting on. Two classes of bug lived
 * in that gap: a form falling back to a document POST, and a refusal that never reached the
 * screen at all.
 *
 * Both are checked below by one question — **is this still the same document?** A frame
 * navigation diffs the answer into the living document, so a value put on `window` before
 * the act is still there afterwards. A document navigation throws the window away and takes
 * the value with it. That single assertion is the reason this file needs a browser.
 *
 * Beside `app/router.ts` because the composed stack is what it drives; an e2e check that
 * exercises one screen belongs beside that screen's controller, like the rest of the suite.
 */

/** Put on `window` before the act. Its survival is the assertion. */
const MARKER = 'the same document'

let app: AppHarness
/** A `sent` invoice, which `assertIssuable` refuses — a rule no screen offers a control for. */
let sentInvoiceId: string

beforeAll(async () => {
  app = await startApp()

  let invoices = await app.repository.listInvoices(now().year)
  let refusable = invoices.find((invoice) => invoice.status === 'sent')
  if (refusable === undefined) throw new Error('the fixtures carry no sent invoice to be refused')

  sentInvoiceId = refusable.id
})

/**
 * A page signed in as the seeded editor.
 *
 * The cookie goes onto the browser rather than through a sign-in route, so the app's handler
 * stays exactly `router.fetch` and the real `session()` middleware is proved to read a cookie
 * the browser actually stored. `t.serve` closes both the server and the page afterwards.
 */
async function openApp(testContext: TestContext): Promise<Page> {
  let server = await createTestServer(app.handler)
  let page = await testContext.serve(server)
  await page.context().addCookies([{ ...app.signInCookie, url: server.baseUrl }])
  return page
}

async function markDocument(page: Page): Promise<void> {
  await page.evaluate((marker) => Object.assign(window, { __e2eDocument: marker }), MARKER)
}

async function documentMarker(page: Page): Promise<unknown> {
  return page.evaluate(() => Reflect.get(window, '__e2eDocument') ?? null)
}

/**
 * Records what each intercepted navigation was answered with, so a status can be asserted.
 *
 * Keyed by method as well as path, because a form usually posts to the address it was
 * fetched from: `/customers/new` answers 200 to the GET that drew it and 400 to the POST
 * that was refused, and a key of the path alone would keep whichever landed last.
 */
function watchStatuses(page: Page): { of: (method: string, path: string) => number | undefined } {
  let statuses = new Map<string, number>()
  page.on('response', (response) => {
    let path = new URL(response.url()).pathname
    statuses.set(`${response.request().method()} ${path}`, response.status())
  })

  return { of: (method, path) => statuses.get(`${method} ${path}`) }
}

describe('the app in a browser', () => {
  it('keeps the document when a form is accepted', async (testContext) => {
    let page = await openApp(testContext)
    let statuses = watchStatuses(page)

    await page.goto(routes.customers.new.href())
    await markDocument(page)

    await page.locator('[name="name"]').fill('Družstvo Příklad')
    await page.locator('[name="email"]').fill('ucetni@external.test')
    await page.getByRole('button', { name: 'Založit odběratele' }).click()

    await page.getByRole('heading', { name: 'Družstvo Příklad' }).waitFor()

    assert.equal(statuses.of('POST', routes.customers.create.href()), 303)
    assert.equal(await documentMarker(page), MARKER)
  })

  it('renders a refusal as the page it happened on, at 400', async (testContext) => {
    let page = await openApp(testContext)
    let statuses = watchStatuses(page)

    await page.goto(routes.customers.new.href())
    await markDocument(page)

    /*
     * Everything the browser itself checks is filled in, and only what the *server* checks
     * is wrong. An empty `required` field would be caught by constraint validation before a
     * request was ever made, which proves nothing about the page a refusal comes back as.
     */
    await page.locator('[name="name"]').fill('Družstvo Příklad')
    await page.locator('[name="email"]').fill('ucetni@external.test')
    await page.locator('[name="identificationNumber"]').fill('123')
    await page.getByRole('button', { name: 'Založit odběratele' }).click()

    let invalid = page.locator('[aria-invalid="true"]')
    await invalid.waitFor()

    // Through `aria-describedby`, because that is the association a screen reader follows —
    // finding the sentence any other way would not prove the field is the one it belongs to.
    let errorId = await invalid.getAttribute('aria-describedby')
    assert.ok(errorId !== null, 'the invalid field points at its error')
    assert.match(await page.locator(`#${errorId}`).innerText(), /IČO/)

    assert.equal(statuses.of('POST', routes.customers.create.href()), 400)
    assert.equal(await documentMarker(page), MARKER)
  })

  it('renders a rule nobody guarded as a page, at 422', async (testContext) => {
    let page = await openApp(testContext)
    let statuses = watchStatuses(page)

    let action = routes.invoices.issue.href({ id: sentInvoiceId })
    await page.goto(routes.invoices.detail.href({ id: sentInvoiceId }))
    await markDocument(page)

    /*
     * Built here rather than clicked, because the point is a refusal no screen offers a
     * control for — the detail page offers no *Vystavit* on an invoice that already carries
     * a number. The CSRF field is copied off the page: `csrf()` compares it against the
     * session, and a form without one would be refused before the rule under test ever ran.
     */
    await page.evaluate((formAction) => {
      let token = document.querySelector<HTMLInputElement>('input[name="_csrf"]')
      let form = document.createElement('form')
      form.action = formAction
      form.method = 'post'
      if (token !== null) form.append(token.cloneNode() as HTMLInputElement)
      document.body.append(form)
      form.requestSubmit()
    }, action)

    await page.getByRole('heading', { name: 'Tohle nešlo' }).waitFor()
    /* The one inside the content: the shell carries an empty live region above `<main>` on
       every screen, for what only the browser finds out (`ui/screen-banner/`). */
    assert.match(await page.getByRole('main').getByRole('alert').innerText(), /už je vystavená/)

    assert.equal(statuses.of('POST', action), 422)
    assert.equal(await documentMarker(page), MARKER)
  })

  it('puts a GET form in the URL', async (testContext) => {
    let page = await openApp(testContext)

    await page.goto(routes.invoices.index.href())
    await markDocument(page)

    await page.locator('[name="q"]').fill('Příklad')
    await page.getByRole('button', { name: 'Zobrazit' }).click()

    await page.waitForURL(/[?&]q=/)
    assert.equal(await documentMarker(page), MARKER)
  })

  it('goes back out of an intercepted navigation', async (testContext) => {
    let page = await openApp(testContext)

    await page.goto(routes.invoices.index.href())
    await page.locator('[name="q"]').fill('Příklad')
    await page.getByRole('button', { name: 'Zobrazit' }).click()
    await page.waitForURL(/[?&]q=/)

    // After the search, so the marker proves the whole round trip was one document rather
    // than only the leg back.
    await markDocument(page)
    await page.goBack()

    await page.waitForURL((url) => url.searchParams.get('q') === null)
    assert.equal(await documentMarker(page), MARKER)
  })
})

/** The section's own save button, found by the form it submits rather than by its word. */
const SAVE_ORGANIZATION = 'button[form="settings-organization-form"][type="submit"]'

/**
 * Where the reader is left standing after an act that answers the screen they were on.
 *
 * `data-rmx-reset-scroll="false"` is what asks for it, and it is easily read as inert: a press
 * on a control the reader had scrolled past takes the page up to that control first, which is
 * the click's doing and happens with the attribute or without it. So the measurement only means
 * something when the control is on screen — which is also the only press a person can make.
 *
 * The viewport is made short rather than the page long: `/settings/organization` is 963px at
 * this width, and 320px of window is what turns it into a page with a position to lose.
 */
describe('where an act leaves the reader', () => {
  /** Scrolls so that `selector` is just inside the top of the window, and answers the offset. */
  async function scrollUnder(page: Page, selector: string): Promise<number> {
    let offset = await page.evaluate((target) => {
      let control = document.querySelector(target)
      if (control === null) throw new Error(`no ${target} on the page`)

      let top = control.getBoundingClientRect().top + window.scrollY
      window.scrollTo(0, Math.round(top) - 40)
      return window.scrollY
    }, selector)

    assert.ok(offset > 0, 'the page did not scroll, so holding a position would prove nothing')
    return offset
  }

  /**
   * Fires the act, waits for it to be answered and for the runtime to have finished with it. The
   * wait is registered before the act, because an answer that arrives first is never seen.
   */
  async function settle(page: Page, path: string, act: () => Promise<void>): Promise<void> {
    let answered = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && new URL(response.url()).pathname === path,
    )
    await act()
    await answered
    await page.waitForFunction(() => window.navigation.transition === null)
  }

  it('keeps the place a save was fired from', async (testContext) => {
    let page = await openApp(testContext)
    await page.setViewportSize({ height: 320, width: 1280 })

    await page.goto(routes.settings.organization.href())
    let offset = await scrollUnder(page, SAVE_ORGANIZATION)

    await settle(page, routes.settings.saveOrganization.href(), () => page.click(SAVE_ORGANIZATION))

    assert.equal(await page.evaluate(() => window.scrollY), offset)
  })

  /* The other half: a screen somebody arrives at opens where a screen opens. */
  it('opens a screen the act navigates to at the top', async (testContext) => {
    let page = await openApp(testContext)
    await page.setViewportSize({ height: 320, width: 1280 })

    await page.goto(routes.settings.organization.href())
    await scrollUnder(page, SAVE_ORGANIZATION)

    await page.click(`a[href="${routes.customers.index.href()}"]`)
    await page.waitForURL((url) => url.pathname === routes.customers.index.href())
    /* The URL changes when the entry commits; the scroll is the runtime's next move, so the
       assertion has to wait for the transition rather than for the address. */
    await page.waitForFunction(() => window.navigation.transition === null)

    assert.equal(await page.evaluate(() => window.scrollY), 0)
  })
})

/**
 * Delays the next request that matches, and lets every later one through.
 *
 * A wait is the subject here, so it has to be made rather than hoped for: the fixtures answer
 * in single-digit milliseconds and nothing in the app is slow enough to cross 300 ms on this
 * machine. Only the next one, because the answer's own page pulls its assets through the same
 * route and delaying those would time the test out rather than test it.
 */
async function delayNextRequest(page: Page, match: string, ms: number): Promise<void> {
  let delayed = false
  await page.route(match, async (route) => {
    if (!delayed) {
      delayed = true
      await new Promise((resolve) => setTimeout(resolve, ms))
    }
    await route.continue()
  })
}

/**
 * Starts recording whether the line is ever drawn, and hands back the answer.
 *
 * A `MutationObserver` rather than a poll, because the claim is *„do 300 ms se nekreslí nic"*
 * — an attribute that appeared for 20 ms and went away again would pass a poll and break the
 * promise. The observer survives the update: a frame navigation diffs the document, so the
 * element it is watching is the same element afterwards.
 */
async function watchTheLine(page: Page): Promise<() => Promise<boolean>> {
  await page.evaluate(() => {
    let line = document.querySelector('[data-waiting-line]')
    if (line === null) throw new Error('no waiting line on the page')

    Object.assign(window, { __e2eDrawn: false })
    new MutationObserver(() => {
      if (line.hasAttribute('data-waiting')) Object.assign(window, { __e2eDrawn: true })
    }).observe(line, { attributeFilter: ['data-waiting'] })
  })

  return () => page.evaluate(() => Reflect.get(window, '__e2eDrawn') === true)
}

describe('waiting for the server', () => {
  it('says nothing about a wait the reader never had', async (testContext) => {
    let page = await openApp(testContext)

    await page.goto(routes.invoices.index.href())
    let wasDrawn = await watchTheLine(page)

    await page.locator('[name="q"]').fill('Příklad')
    await page.getByRole('button', { name: 'Zobrazit' }).click()
    await page.waitForURL(/[?&]q=/)

    assert.equal(await wasDrawn(), false, 'a fast answer drew an indicator')
  })

  it('draws the line once the answer is late', async (testContext) => {
    let page = await openApp(testContext)

    await page.goto(routes.invoices.index.href())
    await delayNextRequest(page, '**/invoices/issued?*', 900)

    await page.locator('[name="q"]').fill('Příklad')
    await page.getByRole('button', { name: 'Zobrazit' }).click()

    await page.locator('[data-waiting-line][data-waiting]').waitFor()
    await page.waitForURL(/[?&]q=/)

    // Gone again the moment the answer is in: the line reports the wait, not the page.
    await page.locator('[data-waiting-line][data-waiting]').waitFor({ state: 'detached' })
  })

  /*
   * The bar is a pseudo-element, so this is the only place its width can be read at all —
   * nothing in the DOM carries it, and `router.fetch` never runs the stylesheet.
   */
  it('fills the track instead of parking partway when motion is refused', async (testContext) => {
    let page = await openApp(testContext)
    await page.emulateMedia({ reducedMotion: 'reduce' })

    await page.goto(routes.invoices.index.href())
    await delayNextRequest(page, '**/invoices/issued?*', 900)

    await page.locator('[name="q"]').fill('Příklad')
    await page.getByRole('button', { name: 'Zobrazit' }).click()
    await page.locator('[data-waiting-line][data-waiting]').waitFor()

    let bar = await page.evaluate(() => {
      let line = document.querySelector('[data-waiting-line]')
      if (line === null) throw new Error('no waiting line on the page')

      let after = getComputedStyle(line, '::after')
      return {
        animation: after.animationName,
        opacity: after.opacity,
        track: line.clientWidth,
        width: after.width,
      }
    })

    assert.equal(bar.animation, 'none', 'the bar was still animating')
    // A share of the track is a percentage, and the length of this wait is unknown.
    assert.equal(bar.width, `${bar.track}px`, 'the bar claimed a share of the track')
    // Tinted, so a full track still reads as a mark rather than as a finished bar.
    assert.equal(bar.opacity, '0.45', 'the filled bar was drawn at full strength')
  })

  it('drops a second submission of a form that is still in the air', async (testContext) => {
    let page = await openApp(testContext)
    let posts = 0
    page.on('request', (request) => {
      if (request.method() === 'POST') posts++
    })

    await page.goto(routes.customers.new.href())
    await delayNextRequest(page, `**${routes.customers.create.href()}`, 900)

    await page.locator('[name="name"]').fill('Spolek Příklad 12')
    await page.locator('[name="email"]').fill('ucetni@external.test')

    /*
     * `requestSubmit` twice rather than two clicks: it is the same `submit` event a press
     * dispatches, and it lands both of them inside the wait without asking Playwright to
     * decide whether a button in a page that is mid-navigation is clickable.
     */
    await page.evaluate(async (action) => {
      let form = document.querySelector<HTMLFormElement>(`form[action="${action}"]`)
      if (form === null) throw new Error('no form to submit twice')

      form.requestSubmit()
      await new Promise((resolve) => setTimeout(resolve, 50))
      form.requestSubmit()
    }, routes.customers.create.href())

    await page.getByRole('heading', { name: 'Spolek Příklad 12' }).waitFor()
    assert.equal(posts, 1, 'the second press became a second request')
  })
})
