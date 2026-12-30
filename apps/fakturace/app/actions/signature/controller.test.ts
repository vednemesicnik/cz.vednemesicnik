import { type TestBrowser, textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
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
const LABEL = routes.signature.askIssuerLabel.href()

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
  return await textOf(response)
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
  label: string,
): Promise<Response> {
  return browser.post(LABEL, { _csrf: token, label })
}

describe("a signature of one's own", () => {
  it('is uploaded, shown, and taken off again', async () => {
    let { browser, token } = await signedIn()
    assert.match(await pageOf(browser), /nebo sem soubor přetáhněte/)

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
    assert.match(without, /nebo sem soubor přetáhněte/)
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
    assert.match(await textOf(wrong), /Vyberte soubor PNG o velikosti nejvýš 500 kB\./)

    let missing = await upload(browser, token, new File([], ''))
    assert.equal(missing.status, 400)
    assert.match(await textOf(missing), /Vyberte soubor s podpisem\./)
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
    assert.deepEqual(new Uint8Array(await image.arrayBuffer()), PNG)
  })

  /* On a shared computer nobody may see the picture after its person signed out. */
  it('is asked for again every time, and answered without the bytes', async () => {
    let { browser, token } = await signedIn()
    await upload(browser, token, new File([PNG], 'podpis.png', { type: 'image/png' }))
    let path = routes.signature.image.href({ key: signatureKey(PNG) })

    let image = await browser.get(path)
    assert.equal(image.headers.get('Cache-Control'), 'private, no-cache')
    let again = await browser.get(path, { 'If-None-Match': image.headers.get('ETag') ?? '' })
    assert.equal(again.status, 304)
    assert.equal((await again.arrayBuffer()).byteLength, 0)

    let signedOut = await app.browser().get(path, {
      'If-None-Match': image.headers.get('ETag') ?? '',
    })
    assert.equal(signedOut.status, 303)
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

describe('the word before the name', () => {
  it('is chosen in a dialog over the page, and stands in its row', async () => {
    let person = await signedIn()
    let dialog = await textOf(person.browser.get(LABEL))
    assert.match(dialog, /Vystavil: Marie Horáková/)
    assert.match(dialog, /Vystavila: Marie Horáková/)

    let saved = await choose(person, 'Vystavila')
    assert.equal(saved.status, 303)
    assert.equal(saved.headers.get('Location'), PAGE)

    let page = await pageOf(person.browser)
    assert.match(page, /Změna uložena/)
    assert.match(page, /Vystavila: <strong>Marie Horáková<\/strong>/)
    assert.match(
      await textOf(person.browser.get(LABEL)),
      /<input(?=[^>]*value="Vystavila")(?=[^>]*checked)/,
    )
  })

  it('falls back to the plain form for a word it does not know', async () => {
    let person = await signedIn()

    await choose(person, 'Vystavila')
    await choose(person, 'Vystavilo')

    assert.match(await pageOf(person.browser), /Vystavil: <strong>/)
  })
})
