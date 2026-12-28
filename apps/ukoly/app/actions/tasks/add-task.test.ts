import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import {
  addBoard,
  EVA,
  JANA,
  MARIE,
  startTestApp,
  type TestApp,
  textOf,
  TOMAS,
} from '../../test-app.server.ts'

let testApp: TestApp
let marie: TestBrowser
let jana: TestBrowser

const NEW_TASK = routes.tasks.add.href({ key: 'spolek' })
const FIRST_TASK = routes.tasks.show.href({ key: 'spolek', number: '1' })

/** Sends the form of a new task as Jana, a field with more values once for each. */
async function send(fields: Record<string, string | string[]>, browser = jana): Promise<Response> {
  return browser.post(NEW_TASK, {
    _csrf: await browser.csrfToken(routes.home.href()),
    ...fields,
  } as Record<string, string>)
}

/** The errors at the fields, in their order. */
function fieldErrors(page: string): string[] {
  return [...page.matchAll(/data-field-error=""[\s\S]*?<\/svg><span>([^<]+)</g)].map(
    ([, error = '']) => error.replaceAll('\u00a0', ' '),
  )
}

/** The value of each input with this name. */
function valuesOf(page: string, name: string): string[] {
  return [...page.matchAll(/<input[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) => tag.includes(`name="${name}"`))
    .map((tag) => /value="([^"]*)"/.exec(tag)?.[1] ?? '')
}

describe('a new task', () => {
  beforeEach(async () => {
    await testApp?.close()
    testApp = await startTestApp('add-task')
    marie = testApp.browser()
    await marie.signIn(MARIE)
    await addBoard(marie, { group: 'vsichni', key: 'spolek', name: 'Spolek' })
    await addBoard(marie, { group: 'sefredaktorstvo', key: 'sefredakce', name: 'Šéfredakce' })
    jana = testApp.browser()
    await jana.signIn(JANA)
  })

  after(async () => {
    await testApp.close()
  })

  it('is added from its board, opens and says where it went', async () => {
    let board = await textOf(jana.get(routes.board.href({ key: 'spolek' })))
    assert.match(board, new RegExp(`href="${NEW_TASK}"[^>]*>Přidat úkol<`))

    let added = await send({
      description: 'Postup: https://web.external.test/navod.',
      destination: 'ready',
      'due-on': '2099-12-31',
      title: 'Obnovit doménu',
    })
    assert.equal(added.status, 303)
    assert.equal(added.headers.get('Location'), FIRST_TASK)

    let page = await textOf(jana.get(FIRST_TASK))
    assert.match(page, /Úkol #1 byl přidán do sloupce K řešení\./)
    assert.match(page, /Přidáno rovnou do sloupce K řešení/)
    assert.match(page, /do 31\. prosince 2099/)
    assert.match(page, /href="https:\/\/web\.external\.test\/navod"[^>]*rel="noopener noreferrer"/)
  })

  it('is added once when its form is sent twice', async () => {
    let [formKey = ''] = valuesOf(await textOf(jana.get(NEW_TASK)), 'form-key')
    let fields = { 'form-key': formKey, title: 'Obnovit doménu' }
    let answers = [await send(fields), await send(fields)]

    assert.deepEqual(
      answers.map((answer) => answer.headers.get('Location')),
      [FIRST_TASK, FIRST_TASK],
    )
    let second = routes.tasks.show.href({ key: 'spolek', number: '2' })
    assert.equal((await jana.get(second)).status, 404)
  })

  it('comes back as text while the group cannot be checked, and names no board', async () => {
    testApp.membership.setMode('unavailable')
    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    let answer = await send(
      {
        description: 'Do konce roku.',
        'due-on': '2026-12-31',
        'link-label': 'Tabulka',
        'link-url': 'https://web.external.test/1',
        title: 'Obnovit doménu',
      },
      tomas,
    )

    assert.equal(answer.status, 409)
    let page = (await textOf(answer)).replaceAll('\u00a0', ' ')
    assert.match(page, /Členství teď nelze ověřit/)
    assert.match(page, />Vaše neuložené znění<\/span><\/summary>/)
    assert.match(page, /<b>Obnovit doménu\n<\/b>Do konce roku\.\nTabulka: https:\/\/web\./)
    assert.match(page, /Termín: 31\. 12\. 2026</)
    assert.doesNotMatch(page, /Spolek/)

    /* _Zkusit znovu_ sends the form it was given; Jana's own membership was never unchecked. */
    testApp.membership.setMode('answers')
    assert.match(page, new RegExp(`action="${NEW_TASK}\\?retry=1"`))
    /* Tomáš's token stays out, since the form goes from Jana's session. */
    let { _csrf: _tomas, ...given } = Object.fromEntries(
      [...page.matchAll(/<input[^>]*type="hidden"[^>]*>/g)].map(([tag]) => [
        /name="([^"]*)"/.exec(tag)?.[1] ?? '',
        /value="([^"]*)"/.exec(tag)?.[1] ?? '',
      ]),
    )
    assert.equal((await send(given)).status, 303)
    let task = (await textOf(jana.get(FIRST_TASK))).replaceAll('\u00a0', ' ')
    assert.match(task, /<h1[^>]*>Obnovit doménu</)
    assert.match(task, /Do konce roku\./)
    assert.match(task, /href="https:\/\/web\.external\.test\/1"[^>]*>Tabulka/)
    assert.match(task, /do 31\. prosince 2026/)
  })

  it('comes back as text with a date that does not exist too', async () => {
    testApp.membership.setMode('unavailable')
    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    let page = await textOf(send({ 'due-on': '2026-02-31', title: 'Úkol' }, tomas))
    assert.match(page, /2026-02-31<\/p>/)
  })

  it('goes to the backlog unless told otherwise', async () => {
    await send({ title: 'Obnovit doménu' })

    assert.match(await textOf(jana.get(FIRST_TASK)), /Úkol #1 byl přidán do zásobníku\./)
  })

  it('refuses a form with every error at its field and in the summary, and keeps it', async () => {
    let refused = await send({
      description: 'Zůstává',
      'link-label': 'Tabulka',
      'link-url': 'javascript:alert(1)',
      title: ' ',
    })
    assert.equal(refused.status, 400)

    let page = await textOf(refused)
    assert.match(page, /Úkol se neuložil — 2 chyby/)
    assert.match(page, /href="#task-link-1-url">Odkaz 1: Zadejte adresu/)
    assert.deepEqual(fieldErrors(page), [
      'Zadejte název úkolu.',
      'Zadejte adresu, která začíná na https:// a obsahuje doménu.',
    ])
    assert.match(page, />Zůstává<\/textarea>/)
    assert.deepEqual(valuesOf(page, 'link-label'), ['Tabulka'])
    assert.equal((await jana.get(FIRST_TASK)).status, 404)
  })

  it('adds and removes a link without the script, with everything typed kept', async () => {
    let more = await send({
      intent: 'add-link',
      'link-label': 'První',
      'link-url': 'https://web.external.test/1',
      title: 'Rozepsaný',
    })
    assert.equal(more.status, 200)
    let page = await textOf(more)
    assert.deepEqual(valuesOf(page, 'link-label'), ['První', ''])
    assert.deepEqual(valuesOf(page, 'title'), ['Rozepsaný'])
    assert.match(
      page,
      /<input[^>]*autofocus[^>]*id="task-link-2-url"|id="task-link-2-url"[^>]*autofocus/,
    )
    assert.doesNotMatch(page, /Úkol se neuložil/)

    let fewer = await textOf(
      send({
        intent: 'remove-link-1',
        'link-label': 'První',
        'link-url': 'https://web.external.test/1',
        title: 'Rozepsaný',
      }),
    )
    assert.deepEqual(valuesOf(fewer, 'link-label'), [])
    assert.deepEqual(valuesOf(fewer, 'title'), ['Rozepsaný'])
    assert.match(fewer, /<button(?=[^>]*autofocus)(?=[^>]*id="task-add-link")/)
  })

  it('saves nothing when a link that is not there is to be removed', async () => {
    let answer = await send({ intent: 'remove-link-3', title: 'Rozepsaný' })
    assert.equal(answer.status, 200)
    assert.deepEqual(valuesOf(await textOf(answer), 'title'), ['Rozepsaný'])
    assert.equal((await jana.get(FIRST_TASK)).status, 404)
  })

  it('is not added on a board closed meanwhile, and what was written comes back', async () => {
    let token = await jana.csrfToken(NEW_TASK)
    let close = routes.settings.boards.close.href({ key: 'spolek' })
    await marie.post(close, { _csrf: await marie.csrfToken(routes.settings.index.href()) })

    let refused = await jana.post(NEW_TASK, { _csrf: token, title: 'Obnovit doménu' })
    assert.equal(refused.status, 409)
    let page = await textOf(refused)
    assert.match(page, /Nástěnka je od dnešních \d+:\d\d zavřená\. Úkol se neuložil\./)
    assert.deepEqual(valuesOf(page, 'title'), ['Obnovit doménu'])
    assert.equal((await jana.get(NEW_TASK)).status, 404)
    assert.doesNotMatch(await textOf(jana.get(routes.board.href({ key: 'spolek' }))), /Přidat úkol/)
  })

  it('is not for somebody outside the group, an administrator included', async () => {
    let foreign = routes.tasks.add.href({ key: 'sefredakce' })
    assert.equal((await marie.get(foreign)).status, 404)
    assert.equal((await jana.get(foreign)).status, 404)
    assert.equal((await jana.get(routes.tasks.add.href({ key: 'nikde' }))).status, 404)

    let sent = await marie.post(foreign, {
      _csrf: await marie.csrfToken(routes.home.href()),
      title: 'Úkol',
    })
    assert.equal(sent.status, 404)
    let task = routes.tasks.show.href({ key: 'sefredakce', number: '1' })
    assert.equal((await marie.get(task)).status, 404)

    let eva = testApp.browser()
    await eva.signIn(EVA)
    assert.equal((await eva.get(NEW_TASK)).status, 404)
  })
})
