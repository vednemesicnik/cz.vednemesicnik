import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { openLinks } from '../../data/schema.generated.ts'
import { routes } from '../../routes.ts'
import { EVA, JAKUB, textOf } from '../../test-app.server.ts'
import {
  create,
  inviteeEmails,
  keyOf,
  onDatabase,
  organiser,
  signedIn,
  startMeetings,
  testApp,
  vote,
} from './meeting-steps.server.ts'
import { CREATED_MESSAGE } from './new-meeting-text.ts'
import { answerDialog, sharedPathOf } from './open-link-steps.server.ts'
import { OPEN_LINK_MESSAGES } from './open-link-text.ts'

async function openLinkCount(key: string): Promise<number> {
  return onDatabase((database) => database.count(openLinks, { where: { meeting_key: key } }))
}

describe('The open link (17a, 17b, 17g)', () => {
  beforeEach(async () => {
    await startMeetings('open-link')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('offers the link in 12a and creates the meeting with nobody else invited', async () => {
    let jakub = await organiser()
    let form = await textOf(jakub.get(routes.meetings.new.href()))
    assert.match(form, /<input name="open_link"[^>]*type="checkbox"/)
    assert.match(form, /Vytvořit otevřený odkaz/)
    assert.match(form, /\(nepovinné\)/)

    let response = await create(jakub, {
      group: [],
      invitee: [],
      open_link: 'on',
      votes_visible: [],
    })
    assert.equal(response.status, 303)
    let key = keyOf(response)
    assert.equal(testApp.notices.outbox.length, 0)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email])

    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, new RegExp(CREATED_MESSAGE.replace('.', '\\.')))
    assert.match(page, /Otevřený odkaz<\/h2>/)
    assert.match(page, /zatím se přes něj nikdo nepřidal/)
    assert.match(page, /data-changed=""/)
    assert.match(page, /Kopírovat/)
    /* The address, _Kopírovat_ and the place kept for _Sdílet_ share one row (`17b`). */
    assert.match(
      page,
      /<div data-send-link-row=""(?:(?!<\/div>).)*Kopírovat(?:(?!<\/div>).)*Sdílet/s,
    )
    assert.match(page, new RegExp(`127\\.0\\.0\\.1:44310/m/${key}/o/`))
    /* Tinted until the next load only. */
    assert.doesNotMatch(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /data-changed=""/,
    )
    /* Without the link, the organiser alone is refused as before. */
    let refused = await create(jakub, { group: [], invitee: [] })
    assert.equal(refused.status, 400)
  })

  it('turns the link on from ⋯, hiding the votes unless chosen, once for two tabs', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(
      page,
      /<div data-detail-header-actions=""[^>]*>(?:(?!<\/div>).)*Další akce schůzky Redakční rada · prosinec/s,
    )
    assert.match(page, /Zapnout otevřený odkaz…/)
    assert.doesNotMatch(page, /Otevřený odkaz<\/h2>/)

    let ask = routes.meetings.askSharedOn.href({ key })
    let dialog = await textOf(jakub.get(ask))
    assert.match(dialog, /Zapnout otevřený odkaz\?/)
    assert.match(dialog, /<input name="votes_visible"/)
    assert.doesNotMatch(dialog, /později je nepůjde zpřístupnit/)

    let sent = await answerDialog(jakub, ask, routes.meetings.sharedOn.href({ key }))
    assert.equal(sent.headers.get('Location'), `/m/${key}`)
    let after = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(after, new RegExp(OPEN_LINK_MESSAGES.on.replace('.', '\\.')))
    assert.match(after, /hlasy ostatních vidíte jen vy/)
    assert.doesNotMatch(after, /Zapnout otevřený odkaz/)

    /* A second tab sends the dialog again: nothing new. */
    await jakub.post(routes.meetings.sharedOn.href({ key }), {
      _csrf: await jakub.csrfToken(routes.meetings.show.href({ key })),
    })
    assert.equal(await openLinkCount(key), 1)
  })

  it('warns in 17a that hiding cannot be undone once somebody voted, and keeps votes shown when chosen', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    await vote(jakub, key, ['yes', 'no'])
    let ask = routes.meetings.askSharedOn.href({ key })
    assert.match(await textOf(jakub.get(ask)), /později je nepůjde zpřístupnit/)
    await answerDialog(jakub, ask, routes.meetings.sharedOn.href({ key }), { votes_visible: 'on' })
    assert.doesNotMatch(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /hlasy ostatních vidíte jen vy/,
    )
  })

  it('issues a new link and turns it off through their dialogs, never a third link from a second tab', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { open_link: 'on' }))
    let first = await sharedPathOf(jakub, key)
    let askNew = routes.meetings.askSharedNew.href({ key })
    let askOff = routes.meetings.askSharedOff.href({ key })
    let html = await (await jakub.get(askNew)).text()
    assert.match(html, /Vydat nový otevřený odkaz\?/)
    let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
    let shown = /name="replacing" type="hidden" value="([a-z0-9]+)"/.exec(html)?.[1] ?? ''

    await jakub.post(routes.meetings.sharedNew.href({ key }), { _csrf: csrf, replacing: shown })
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /Nasdílejte nový odkaz tam, kde jste sdíleli původní\. Starý už neplatí\./)
    let second = await sharedPathOf(jakub, key)
    assert.notEqual(second, first)

    /* The second tab still shows the first link. */
    await jakub.post(routes.meetings.sharedNew.href({ key }), { _csrf: csrf, replacing: shown })
    page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /Otevřený odkaz se mezitím změnil\./)
    assert.equal(await openLinkCount(key), 2)
    assert.equal(await sharedPathOf(jakub, key), second)

    assert.match(await textOf(jakub.get(askOff)), /Vypnout otevřený odkaz\?/)
    await answerDialog(jakub, askOff, routes.meetings.sharedOff.href({ key }))
    page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /Otevřený odkaz je vypnutý\./)
    assert.doesNotMatch(page, /Otevřený odkaz<\/h2>/)
    assert.match(page, /Zapnout otevřený odkaz…/)

    await jakub.post(routes.meetings.sharedNew.href({ key }), { _csrf: csrf, replacing: shown })
    assert.match(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /Otevřený odkaz už je vypnutý\./,
    )
    assert.equal(await openLinkCount(key), 2)
  })

  it('lets only the organiser reach the dialogs', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { invitee: ['eva.mala@vednemesicnik.test'] }))
    let eva = await signedIn(EVA)
    assert.equal((await eva.get(routes.meetings.askSharedOn.href({ key }))).status, 403)
    assert.doesNotMatch(
      await textOf(eva.get(routes.meetings.show.href({ key }))),
      /<div data-detail-header-actions/,
    )
    let csrf = await eva.csrfToken(routes.meetings.show.href({ key }))
    let sent = await eva.post(routes.meetings.sharedOn.href({ key }), { _csrf: csrf })
    assert.equal(sent.status, 403)
    assert.equal(await openLinkCount(key), 0)
    let anonymous = testApp.browser()
    let response = await anonymous.get(routes.meetings.askSharedOn.href({ key }))
    assert.match(response.headers.get('Location') ?? '', /^\/sign-in\/google\?silent=1&/)
  })
})
