import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { openDatabase } from '../../data/database.server.ts'
import { routes } from '../../routes.ts'
import { EVA, JAKUB, PETR, textOf } from '../../test-app.server.ts'
import {
  create,
  GUEST,
  guestBrowser,
  inviteeEmails,
  keyOf,
  organiser,
  requestLink,
  setState,
  signedIn,
  startMeetings,
  testApp,
} from './meeting-steps.server.ts'
import { answerDialog, meetingWithLink, sharedPathOf } from './open-link-steps.server.ts'

describe('The open link (17a, 17b, 17g)', () => {
  beforeEach(async () => {
    await startMeetings('open-link')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('makes a signed-in member an invitee who came through it, marked for the organiser', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [GUEST], open_link: 'on' }))
    let path = await sharedPathOf(jakub, key)

    let eva = await signedIn(EVA)
    let joined = await eva.get(path)
    assert.equal(joined.status, 303)
    assert.equal(joined.headers.get('Location'), `/m/${key}`)
    assert.equal(joined.headers.get('Cache-Control'), 'no-store')
    let page = await textOf(eva.get(routes.meetings.show.href({ key })))
    assert.match(page, /Jste mezi pozvanými\. Schůzku najdete i v přehledu\./)
    assert.match(page, /Váš hlas/)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, GUEST, EVA.email])

    /* Opened again: the meeting, with no toast. */
    assert.equal((await eva.get(path)).headers.get('Location'), `/m/${key}`)
    assert.doesNotMatch(await textOf(eva.get(routes.meetings.show.href({ key }))), /Jste mezi/)

    let organisers = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(organisers, /přes odkaz se přidal 1 člověk/)
    assert.match(organisers, /přes odkaz · bez hlasu/)
  })

  it('lets a member join past a meeting cookie whose link no longer holds, and forgets it', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { invitee: [GUEST], open_link: 'on' }))
    let path = await sharedPathOf(jakub, key)
    let browser = await guestBrowser(key)
    await requestLink(testApp.browser(), key, GUEST)
    await browser.signIn(EVA)

    let joined = await browser.get(path)
    assert.equal(joined.status, 303)
    assert.equal(joined.headers.get('Location'), `/m/${key}`)
    assert.match(joined.headers.get('Set-Cookie') ?? '', /schuzky_guest=;[^,]*Max-Age=0/)
    assert.equal((await inviteeEmails(key)).at(-1), EVA.email)
  })

  it('draws the visitor’s form for somebody signed out, with the way to sign in back to the link', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { open_link: 'on', votes_visible: [] }))
    let path = await sharedPathOf(jakub, key)
    let response = await testApp.browser().get(path)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.equal(response.headers.get('Referrer-Policy'), 'same-origin')
    let html = await textOf(response)
    assert.match(html, /<h1[^>]*>Redakční rada · prosinec<\/h1>/)
    assert.match(html, /Čeká na váš hlas/)
    assert.match(html, /Máte účet @vednemesicnik\.test\?/)
    let start = /href="(\/sign-in\/google\?[^"]+)"/.exec(html)?.[1]?.replaceAll('&amp;', '&')
    assert.equal(new URL(start ?? '', 'http://x').searchParams.get('redirectTo'), path)
    assert.match(html, /<input[^>]*autocomplete="name"[^>]*name="name"/)
    assert.match(html, /<input[^>]*autocomplete="email"[^>]*name="email"[^>]*type="email"/)
    assert.match(html, /Vaše jméno uvidí jen organizátor schůzky\./)
    assert.match(html, /Na tuto adresu se odešle odkaz k potvrzení hlasu\./)
    assert.match(
      html,
      /Bez potvrzení se údaje z.formuláře smažou nejdřív týden po odeslání formuláře\./,
    )
    assert.match(html, /Poslat odkaz k potvrzení/)
    assert.match(html, /Hlas se zaznamená, až otevřete odkaz z e-mailu\./)
    assert.match(html, /Váš hlas uvidí jen organizátor schůzky\./)
    assert.match(html, /name="drawnAt" type="hidden"/)
    assert.match(html, /<div hidden><label>Fax<input autocomplete="off" name="fax"/i)
    assert.doesNotMatch(html, /Hlasujete jako/)
  })

  it('answers each state of 17g with its card, and an unknown key with 10c', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { open_link: 'on' }))
    let first = await sharedPathOf(jakub, key)
    let stranger = testApp.browser()

    let unknown = await stranger.get(`/m/${key}/o/${'x'.repeat(43)}`)
    assert.equal(unknown.headers.get('Location'), `/m/${key}`)

    await answerDialog(
      jakub,
      routes.meetings.askSharedNew.href({ key }),
      routes.meetings.sharedNew.href({ key }),
    )
    let replaced = await stranger.get(first)
    assert.equal(replaced.status, 410)
    assert.equal(replaced.headers.get('Cache-Control'), 'no-store')
    assert.equal(replaced.headers.get('Referrer-Policy'), 'same-origin')
    assert.match(
      await textOf(replaced),
      /Požádejte organizátora schůzky „Redakční rada · prosinec“ o nový odkaz\. Původní už neplatí\./,
    )

    let second = await sharedPathOf(jakub, key)
    await answerDialog(
      jakub,
      routes.meetings.askSharedOff.href({ key }),
      routes.meetings.sharedOff.href({ key }),
    )
    assert.match(
      await textOf(stranger.get(second)),
      /Otevřený odkaz na schůzku „Redakční rada · prosinec“ už je vypnutý\./,
    )

    let other = keyOf(await create(jakub, { open_link: 'on' }))
    let path = await sharedPathOf(jakub, other)
    await setState(other, 'pick')
    let pick = await textOf(stranger.get(path))
    assert.match(pick, /Hlasování skončilo/)
    assert.match(pick, new RegExp(`Hlasování o schůzce Redakční rada · prosinec skončilo`))
    await setState(other, 'cancelled')
    assert.match(
      await textOf(stranger.get(path)),
      /Schůzka „Redakční rada · prosinec“ je zrušená\./,
    )
    await setState(other, 'past')
    assert.match(await textOf(stranger.get(path)), /Schůzka „Redakční rada · prosinec“ proběhla /)
  })

  it('answers a full meeting with its card for everybody but an invitee', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { open_link: 'on' }))
    let path = await sharedPathOf(jakub, key)
    let opened = openDatabase(testApp.databaseFile)
    try {
      let count = (await inviteeEmails(key)).length
      for (let index = count; index < 60; index += 1) {
        let email = `doplneny-${index}@vednemesicnik.test`
        await opened.database.exec(
          sql`INSERT INTO people (email, kind) VALUES (${email}, 'domain')`,
        )
        await opened.database.exec(
          sql`INSERT INTO invitees (id, meeting_key, email) VALUES (${newRowId()}, ${key}, ${email})`,
        )
      }
    } finally {
      await opened.close()
    }
    let full = await testApp.browser().get(path)
    assert.equal(full.status, 409)
    assert.match(
      await textOf(full),
      /už má 60 pozvaných\. Pokud se chcete přidat, napište organizátorovi\./,
    )
    let eva = await signedIn(EVA)
    assert.equal((await eva.get(path)).status, 409)
    assert.equal((await jakub.get(path)).headers.get('Location'), `/m/${key}`)
  })
})

describe('A visitor through the open link (17c–17g)', () => {
  beforeEach(async () => {
    await startMeetings('visitor')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('shows a visitor a guest without a name as _Host_, never the address', async () => {
    let { path } = await meetingWithLink({ votes_visible: 'on' })
    let html = await textOf(testApp.browser().get(path))
    assert.match(html, /Hlasy ostatních/)
    assert.match(html, />Host</)
    assert.doesNotMatch(html, /ondra\.cerny/)
  })

  it('takes an account off the domain from the form’s sign-in back to the form, saying why', async () => {
    let { path } = await meetingWithLink()
    let visitor = testApp.browser()
    await visitor.get(path)
    let back = await visitor.signIn(PETR, path)
    assert.equal(back.headers.get('Location'), `${path}?error=domain`)
    let html = await textOf(visitor.get(`${path}?error=domain`))
    assert.match(html, /Vyberte účet Google, který spolek založil na doméně @vednemesicnik\.test\./)
    assert.match(html, /Poslat odkaz k potvrzení/)
  })

  it('sends an account off the domain from anywhere else to the sign-in page', async () => {
    let { key } = await meetingWithLink()
    let back = await testApp.browser().signIn(PETR, `/m/${key}`)
    assert.match(back.headers.get('Location') ?? '', /^\/sign-in\?error=domain&redirectTo=/)
  })
})
