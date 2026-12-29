import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { signatureKey } from '../../data/signatures.server.ts'
import { FAKE_ACCOUNTS } from '../../fake-people.ts'
import { routes } from '../../routes.ts'
import { ORIGIN, startTestApp } from '../../test-app.server.ts'

/*
 * _Váš podpis_, driven through the whole app, since who is signed in is the half of every answer
 * here: whose signature the page shows, and whose it stores.
 */

/** The first bytes of a PNG, which is all the store and the upload look at. */
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02])

const PAGE = routes.signature.index.href()

let app: Awaited<ReturnType<typeof startTestApp>>

beforeAll(async () => {
  app = await startTestApp()
})

afterAll(() => app.close())

async function signedIn(account: keyof typeof FAKE_ACCOUNTS = 'editor') {
  let browser = app.browser()
  await browser.signIn(FAKE_ACCOUNTS[account])
  let token = await browser.csrfToken(PAGE)
  assert.notEqual(token, '')
  return { browser, token }
}

async function pageOf(browser: TestBrowser): Promise<string> {
  let response = await browser.get(PAGE)
  assert.equal(response.status, 200)
  return await response.text()
}

function upload(browser: TestBrowser, token: string, file: File): Promise<Response> {
  let body = new FormData()
  body.set('_csrf', token)
  body.set('signature', file)
  return browser.request(routes.signature.save.href(), {
    body,
    headers: { Origin: ORIGIN },
    method: 'POST',
  })
}

function choose(
  { browser, token }: { browser: TestBrowser; token: string },
  preference: string,
  value: string,
  accept?: string,
): Promise<Response> {
  return browser.post(
    routes.signature.preference.href(),
    { _csrf: token, preference, value },
    ORIGIN,
    accept === undefined ? {} : { Accept: accept },
  )
}

describe("a signature of one's own", () => {
  it('is uploaded, shown, and taken off again', async () => {
    let { browser, token } = await signedIn()
    assert.match(await pageOf(browser), /Přetáhněte sem PNG/)

    let uploaded = await upload(
      browser,
      token,
      new File([PNG], 'podpis.png', { type: 'image/png' }),
    )
    assert.equal(uploaded.status, 303)
    assert.equal(uploaded.headers.get('Location'), PAGE)

    let shown = await pageOf(browser)
    assert.match(shown, new RegExp(`src="/signature/${signatureKey(PNG)}"`))
    assert.match(shown, /Podpis uložen/)

    let removed = await browser.post(routes.signature.save.href(), {
      _csrf: token,
      intent: 'remove',
    })
    assert.equal(removed.status, 303)
    assert.equal(removed.headers.get('Location'), PAGE)

    let without = await pageOf(browser)
    assert.match(without, /Přetáhněte sem PNG/)
    assert.match(without, /Podpis odebrán/)
  })

  it("is nobody else's: a colleague sees and stores their own", async () => {
    let { browser, token } = await signedIn()
    await upload(browser, token, new File([PNG], 'podpis.png', { type: 'image/png' }))

    let colleague = await signedIn('colleague')
    assert.doesNotMatch(await pageOf(colleague.browser), /src="\/signature\//)
    await colleague.browser.post(routes.signature.save.href(), {
      _csrf: colleague.token,
      intent: 'remove',
    })

    assert.match(await pageOf(browser), /src="\/signature\//)
  })

  it('is refused with the reason beside the area', async () => {
    let { browser, token } = await signedIn('colleague')

    let wrong = await upload(browser, token, new File(['GIF89a'], 'podpis.gif'))
    assert.equal(wrong.status, 400)
    assert.match(await wrong.text(), /role="alert"[^>]*>Podpis musí být PNG/)

    let missing = await upload(browser, token, new File([], ''))
    assert.equal(missing.status, 400)
    assert.match(await missing.text(), /role="alert"[^>]*>Vyberte soubor s podpisem\./)
  })

  /* A form answered with a 303 back to its page leaves the reader where they stood only when it
     says so; without the attribute the runtime opens the answer at the top. */
  it('leaves the reader beside the signature they replaced', async () => {
    let { browser } = await signedIn()

    let form = /<form[^>]*action="\/signature"[^>]*>/.exec(await pageOf(browser))?.[0]
    assert.match(form ?? '', /data-rmx-reset-scroll="false"/)
  })
})

/* Nothing else sees this address fail: a broken image reaches the page as nothing at all. */
describe('the image of a signature', () => {
  it('comes back as it was stored, whoever of the group asks', async () => {
    let { browser, token } = await signedIn()
    await upload(browser, token, new File([PNG], 'podpis.png', { type: 'image/png' }))

    let colleague = await signedIn('colleague')
    let image = await colleague.browser.get(routes.signature.image.href({ key: signatureKey(PNG) }))

    assert.equal(image.status, 200)
    assert.equal(image.headers.get('Content-Type'), 'image/png')
    assert.match(image.headers.get('Cache-Control') ?? '', /^private,/)
    assert.deepEqual(new Uint8Array(await image.arrayBuffer()), PNG)
  })

  it('is a 404 for a key nothing was stored under', async () => {
    let { browser } = await signedIn()

    let image = await browser.get(routes.signature.image.href({ key: 'a'.repeat(64) }))
    assert.equal(image.status, 404)
  })

  it('asks for a sign-in', async () => {
    let image = await app.browser().get(routes.signature.image.href({ key: signatureKey(PNG) }))
    assert.equal(image.status, 303)
  })
})

/*
 * The address answers two callers: a submitted form needs somewhere to land, the island asks for
 * nothing back. The island tells a stored choice by the 204, since an expired sign-in is a 303 too
 * and a fetch cannot see past it.
 */
describe('a choice that applies on the click', () => {
  it('sends a submitted form back to the page, and answers the island with nothing', async () => {
    let person = await signedIn()

    let submitted = await choose(person, 'theme', 'dark')
    assert.equal(submitted.status, 303)
    assert.equal(submitted.headers.get('Location'), PAGE)
    assert.match(submitted.headers.get('Set-Cookie') ?? '', /fakturace_theme=/)

    let island = await choose(person, 'theme', 'light', 'application/json')
    assert.equal(island.status, 204)
    assert.equal(island.headers.get('Location'), null)
    assert.match(island.headers.get('Set-Cookie') ?? '', /fakturace_theme=/)
  })

  /* The third theme is the absence of a cookie. An answer that forgot to expire it would leave the
     island showing "podle systému" over a page still pinned to the old colour. */
  it('forgets the theme in both shapes', async () => {
    let person = await signedIn()

    for (let accept of [undefined, 'application/json']) {
      let response = await choose(person, 'theme', 'system', accept)
      assert.match(response.headers.get('Set-Cookie') ?? '', /Max-Age=0/)
    }
  })

  it('stores the word on the person', async () => {
    let person = await signedIn()

    await choose(person, 'issuer-label', 'Vystavila')
    assert.match(
      await pageOf(person.browser),
      /aria-pressed="true"[^>]*name="value"[^>]*value="Vystavila"/,
    )

    /* A word it does not know leaves the plain form, as for somebody who never chose. */
    await choose(person, 'issuer-label', 'Vystavilo')
    assert.match(
      await pageOf(person.browser),
      /aria-pressed="true"[^>]*name="value"[^>]*value="Vystavil"/,
    )
  })

  /* It validates nothing, so what it writes is a closed set. The association's own choice is not
     in it, and neither is what an object inherits. */
  it('refuses every other key', async () => {
    let person = await signedIn()

    for (let preference of ['jazyk', 'qr', 'toString', 'constructor']) {
      let response = await choose(person, preference, 'no', 'application/json')
      assert.equal(response.status, 400, preference)
    }
  })

  it('never passes an ended sign-in for a stored choice', async () => {
    let person = await signedIn('colleague')

    let response = await choose(
      { browser: app.browser(), token: person.token },
      'theme',
      'dark',
      'application/json',
    )

    assert.notEqual(response.status, 204)
    assert.doesNotMatch(response.headers.get('Set-Cookie') ?? '', /fakturace_theme/)
  })
})
