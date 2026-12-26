import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { JANA, MARIE, startTestApp, type TestApp, textOf, TOMAS } from '../../test-app.server.ts'
import { CHANGED_MESSAGE } from './link-words.ts'

let testApp: TestApp
let marie: ReturnType<TestApp['browser']>
/** The section of `sefredaktorstvo@` (Marie, Tomáš); `vsichni@` (Marie, Jana) are its keepers. */
let redakce: string
/** Its links _Jedna_, _Dva_ and _Tři_, in that order. */
let ids: [string, string, string]

async function send(path: string, fields: Record<string, string>): Promise<Response> {
  return marie.post(path, { _csrf: await marie.csrfToken(routes.links.index.href()), ...fields })
}

function orderMode(): Promise<string> {
  return textOf(marie.get(`${routes.links.index.href()}?order=${redakce}`))
}

function linkIds(page: string): string[] {
  return [...page.matchAll(/id="link-([0-9a-z]{24})"/g)].map(([, id]) => id!)
}

async function present(): Promise<string[]> {
  return linkIds(await textOf(marie.get(routes.links.index.href())))
}

/** Sends the form of a link's row, from the order `seen` or the one the test began with. */
function move(
  id: string,
  { seen = ids, ...fields }: { direction?: string; seen?: readonly string[]; to?: string },
): Promise<Response> {
  return send(routes.links.move.href({ id }), { seen: seen.join(','), to: '', ...fields })
}

/** Removes a link the way its button does. */
async function remove(id: string): Promise<void> {
  let action = routes.links.remove.href({ id })
  let page = await textOf(marie.get(routes.links.index.href()))
  let version = /name="version" type="hidden" value="(\d+)"/.exec(
    page.slice(page.indexOf(`action="${action}"`)),
  )
  assert.equal((await send(action, { version: version![1]! })).status, 303)
}

/** What the page says of a move to a screen reader. */
function saidMove(page: string): string {
  return /<span role="status" class="vdm-sr-only">(Přesunuto[^<]*)</.exec(page)?.[1] ?? ''
}

describe('the order of the links', () => {
  beforeEach(async () => {
    await testApp?.close()
    testApp = await startTestApp('link-order')
    marie = testApp.browser()
    await marie.signIn(MARIE)
    let addSection = (fields: Record<string, string>) =>
      send(routes.settings.sections.create.href(), fields)
    await addSection({ group: 'sefredaktorstvo@vednemesicnik.test', name: 'Redakce' })
    await addSection({ group: 'vsichni@vednemesicnik.test', keepsContent: 'on', name: 'Spolek' })
    let settings = await textOf(marie.get(routes.settings.index.href()))
    redakce = /\/admin\/settings\/sections\/([0-9a-z]{24})\/edit/.exec(settings)![1]!
    for (let label of ['Jedna', 'Dva', 'Tři']) {
      let url = 'https://zapisy.external.test/'
      await send(routes.links.create.href(), { description: '', label, section: redakce, url })
    }
    ids = (await present()) as [string, string, string]
  })

  after(async () => {
    await testApp.close()
  })

  it('names where a link leads, and its description too when another would read the same', async () => {
    let url = 'https://drive.external.test/'
    for (let description of ['Výbor', 'Valné hromady']) {
      await send(routes.links.create.href(), {
        description,
        label: 'Zápisy',
        section: redakce,
        url,
      })
    }
    await send(routes.links.create.href(), {
      description: 'Kde se domlouváme',
      label: 'Slack',
      section: redakce,
      url,
    })
    let page = await orderMode()
    assert.match(page, />Výbor · drive\.external\.test</)
    assert.match(page, />Valné hromady · drive\.external\.test</)
    assert.doesNotMatch(page, /Kde se domlouváme/)
  })

  it('has a mode with a grip, a place and both buttons for each link', async () => {
    let page = await orderMode()
    assert.match(page, /Redakce · řazení/)
    assert.equal(page.match(/data-order-grip=""/g)?.length, 3)
    assert.equal(page.match(/aria-label="Níž: /g)?.length, 3)
    assert.match(page, /zapisy\.external\.test/)
    assert.doesNotMatch(page, /Upravit</)
    assert.equal(saidMove(page), '')
  })

  it('moves a link by a button and comes back to the same button, saying the new place', async () => {
    let [first, second, third] = ids
    let answer = await move(first, { direction: 'down' })
    assert.equal(answer.status, 303)
    assert.equal(answer.headers.get('Location'), `/links?order=${redakce}`)
    let page = await orderMode()
    assert.deepEqual(linkIds(page), [second, first, third])
    assert.match(saidMove(page), /^Přesunuto: Jedna\. Pozice\s2, celkem\s3\.$/)
    assert.match(page, new RegExp(`<li data-changed=""[^>]*id="link-${first}"`))
    assert.match(page, /<button[^>]*autofocus[^>]*aria-label="Níž: Jedna"/)

    assert.doesNotMatch(await orderMode(), /data-changed=""|<button[^>]*autofocus/)
  })

  it('puts a dragged link where it was let go and leaves focus on its row', async () => {
    let [first, second, third] = ids
    let answer = await move(third, { to: '0' })
    assert.equal(answer.headers.get('Location'), `/links?order=${redakce}#link-${third}`)
    let page = await orderMode()
    assert.deepEqual(linkIds(page), [third, first, second])
    assert.match(saidMove(page), /^Přesunuto: Tři\. Pozice\s1, celkem\s3\.$/)
    assert.match(page, new RegExp(`<li autofocus[^>]*id="link-${third}"`))
    assert.deepEqual(await present(), [third, first, second])
  })

  it('says nothing of a press at the end of the list', async () => {
    assert.equal((await move(ids[0], { direction: 'up' })).status, 303)
    let page = await orderMode()
    assert.deepEqual(linkIds(page), ids)
    assert.equal(saidMove(page), '')
    assert.doesNotMatch(page, /data-changed=""/)
    assert.ok(!page.includes(CHANGED_MESSAGE))
  })

  it('refuses a move from an order that changed meanwhile, by a button or a drag', async () => {
    let [first, second, third] = ids
    await move(first, { direction: 'down' })
    await orderMode()
    for (let refused of [{ direction: 'down' }, { to: '2' }]) {
      await move(first, refused)
      let page = await orderMode()
      assert.deepEqual(linkIds(page), [second, first, third])
      assert.ok(page.includes(CHANGED_MESSAGE))
      assert.equal(saidMove(page), '')
    }
  })

  it('puts focus on Hotovo when the link was removed, and on the heading when one link is left', async () => {
    let [first, second, third] = ids
    await remove(third)
    await orderMode()
    await move(third, { to: '0' })
    let page = await orderMode()
    assert.ok(page.includes(CHANGED_MESSAGE))
    assert.match(page, /<a [^>]*autofocus[^>]*>Hotovo</)

    await remove(second)
    await orderMode()
    await move(first, { direction: 'down' })
    page = await orderMode()
    assert.doesNotMatch(page, /Hotovo<|Seřadit</)
    assert.match(page, /<h2 [^>]*autofocus[^>]*>Redakce</)
  })

  it('answers a form it did not draw with 400, and who may not keep the link with 404', async () => {
    let [first] = ids
    for (let fields of [{ direction: 'sideways' }, { to: '-1' }, { seen: ['x'], to: '1' }]) {
      assert.equal((await move(first, fields)).status, 400)
    }
    for (let account of [JANA, TOMAS]) {
      let browser = testApp.browser()
      await browser.signIn(account)
      let answer = await browser.post(routes.links.move.href({ id: first }), {
        _csrf: await browser.csrfToken('/'),
        seen: ids.join(','),
        to: '2',
      })
      assert.equal(answer.status, 404)
    }
    assert.deepEqual(await present(), ids)
  })
})
