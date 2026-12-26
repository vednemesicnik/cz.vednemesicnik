import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { ORDER_SECTIONS_QUERY, routes } from '../../../routes.ts'
import { JANA, MARIE, startTestApp, type TestApp, textOf } from '../../../test-app.server.ts'

let testApp: TestApp
let marie: ReturnType<TestApp['browser']>

async function addSection(fields: Record<string, string>): Promise<void> {
  let token = await marie.csrfToken(routes.settings.sections.add.href())
  let response = await marie.post(routes.settings.sections.create.href(), {
    _csrf: token,
    ...fields,
  })
  assert.equal(response.status, 303)
}

async function orderMode(): Promise<string> {
  return textOf(marie.get(`${routes.settings.index.href()}${ORDER_SECTIONS_QUERY}`))
}

/** The ids of the sections the order mode shows, in its order. */
function sectionIds(page: string): string[] {
  return [...page.matchAll(/id="section-([0-9a-z]{24})"/g)].map(([, id]) => id!)
}

/** The ids of the sections Odkazy shows Marie, who is in every group, in their order. */
async function linksOrder(): Promise<string[]> {
  let page = await textOf(marie.get(routes.links.index.href()))
  return [...page.matchAll(/id="section-([0-9a-z]{24}|everyone)"/g)].map(([, id]) => id!)
}

/** The value of a hidden field in the form whose action is `action`. */
function hiddenValue(page: string, action: string, name: string): string {
  let form = page.slice(page.indexOf(`action="${action}"`))
  let match = form.match(new RegExp(`name="${name}" type="hidden" value="([^"]*)"`))
  assert.ok(match, `no ${name} in the form of ${action}`)
  return match[1]!
}

describe('the order of the sections in Settings', () => {
  beforeEach(async () => {
    await testApp?.close()
    testApp = await startTestApp('section-order')
    marie = testApp.browser()
    await marie.signIn(MARIE)
    await addSection({ group: 'vsichni@vednemesicnik.test', keepsContent: 'on', name: 'Spolek' })
  })

  after(async () => {
    await testApp.close()
  })

  it('offers Seřadit only with two sections or more', async () => {
    let settings = () => textOf(marie.get(routes.settings.index.href()))
    assert.doesNotMatch(await settings(), /Seřadit/)

    await addSection({ group: 'sefredaktorstvo@vednemesicnik.test', name: 'Redakce' })
    assert.match(await settings(), new RegExp(`href="/admin/settings\\${ORDER_SECTIONS_QUERY}`))
  })

  it('draws a grip, Výš and Níž for every section and leaves Pro všechny out of the list', async () => {
    await addSection({ group: 'sefredaktorstvo@vednemesicnik.test', name: 'Redakce' })
    let page = await orderMode()

    assert.match(page, /Sekce · řazení/)
    assert.match(page, />Hotovo</)
    assert.doesNotMatch(page, /Přidat sekci/)
    assert.equal(page.match(/aria-label="Výš: /g)?.length, 2)
    assert.equal(page.match(/action="\/admin\/settings\/sections\/[0-9a-z]{24}\/move"/g)?.length, 2)
    assert.equal(page.match(/data-order-grip=""/g)?.length, 2)
    assert.doesNotMatch(page, /každý přihlášený/)
    assert.match(page, /Část Pro všechny se neřadí\./)
  })

  it('moves a section from the order seen, and refuses an order that changed', async () => {
    await addSection({ group: 'sefredaktorstvo@vednemesicnik.test', name: 'Redakce' })
    let page = await orderMode()
    let [spolek, redakce] = sectionIds(page)
    let move = routes.settings.sections.move.href({ id: redakce! })
    let token = hiddenValue(page, move, '_csrf')
    let seen = hiddenValue(page, move, 'seen')

    let moved = await marie.post(move, { _csrf: token, direction: 'up', seen })
    assert.equal(moved.status, 303)
    assert.equal(moved.headers.get('Location'), `/admin/settings${ORDER_SECTIONS_QUERY}`)
    let ordered = await orderMode()
    assert.deepEqual(sectionIds(ordered), [redakce, spolek])
    assert.match(ordered, /Přesunuto: Redakce\. Pozice\s1, celkem\s2\./)
    assert.match(ordered, /<button[^>]*autofocus[^>]*aria-label="Výš: Redakce"/)
    assert.deepEqual(await linksOrder(), [redakce, spolek, 'everyone'])

    let stale = await marie.post(move, { _csrf: token, direction: 'down', seen })
    assert.equal(stale.status, 303)
    let after = await orderMode()
    assert.deepEqual(sectionIds(after), [redakce, spolek])
    assert.match(after, /Změna se neuložila\. Na stránce vidíte aktuální stav\./)
    assert.doesNotMatch(after, /Přesunuto: /)
  })

  it('puts a dragged section where it was let go and leaves focus on its row', async () => {
    await addSection({ group: 'sefredaktorstvo@vednemesicnik.test', name: 'Redakce' })
    await addSection({ group: 'vybor@vednemesicnik.test', name: 'Výbor' })
    let page = await orderMode()
    let [spolek, redakce, vybor] = sectionIds(page)
    let move = routes.settings.sections.move.href({ id: vybor! })

    let moved = await marie.post(move, {
      _csrf: hiddenValue(page, move, '_csrf'),
      seen: hiddenValue(page, move, 'seen'),
      to: '0',
    })
    assert.equal(
      moved.headers.get('Location'),
      `/admin/settings${ORDER_SECTIONS_QUERY}#section-${vybor}`,
    )
    let ordered = await orderMode()
    assert.deepEqual(sectionIds(ordered), [vybor, spolek, redakce])
    assert.match(ordered, new RegExp(`<li autofocus[^>]*id="section-${vybor}"`))
  })

  it('puts focus on Hotovo when the section was removed, and on the heading when one is left', async () => {
    await addSection({ group: 'sefredaktorstvo@vednemesicnik.test', name: 'Redakce' })
    await addSection({ group: 'vybor@vednemesicnik.test', name: 'Výbor' })
    let page = await orderMode()
    let [, redakce, vybor] = sectionIds(page)
    let _csrf = hiddenValue(page, routes.settings.sections.move.href({ id: vybor! }), '_csrf')
    let moveUp = (id: string) =>
      marie.post(routes.settings.sections.move.href({ id }), {
        _csrf,
        direction: 'up',
        seen: sectionIds(page).join(','),
      })

    await marie.post(routes.settings.sections.remove.href({ id: vybor! }), { _csrf })
    await orderMode()
    await moveUp(vybor!)
    assert.match(await orderMode(), /<a [^>]*autofocus[^>]*>Hotovo</)

    await marie.post(routes.settings.sections.remove.href({ id: redakce! }), { _csrf })
    await orderMode()
    await moveUp(redakce!)
    let single = await orderMode()
    assert.doesNotMatch(single, /Hotovo<|Seřadit</)
    assert.match(single, /<h2 [^>]*autofocus[^>]*>Sekce</)
  })

  it('answers a move without its fields with 400, and refuses somebody who does not administer', async () => {
    await addSection({ group: 'sefredaktorstvo@vednemesicnik.test', name: 'Redakce' })
    let page = await orderMode()
    let [spolek, redakce] = sectionIds(page)
    let move = routes.settings.sections.move.href({ id: redakce! })
    let token = hiddenValue(page, move, '_csrf')

    let bad = await marie.post(move, { _csrf: token, direction: 'sideways', seen: '' })
    assert.equal(bad.status, 400)

    let jana = testApp.browser()
    await jana.signIn(JANA)
    assert.equal(
      (await jana.get(`${routes.settings.index.href()}${ORDER_SECTIONS_QUERY}`)).status,
      404,
    )
    let refused = await jana.post(move, {
      _csrf: await jana.csrfToken(routes.links.index.href()),
      direction: 'up',
      seen: `${spolek},${redakce}`,
    })
    assert.equal(refused.status, 303)
    assert.equal(refused.headers.get('Location'), routes.home.href())
    assert.deepEqual(sectionIds(await orderMode()), [spolek, redakce])
  })
})
