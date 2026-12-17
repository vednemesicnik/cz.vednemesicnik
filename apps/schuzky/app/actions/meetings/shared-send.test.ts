import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'
import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'

import { openDatabase } from '../../data/database.server.ts'
import { now, stamp } from '../../domain/time.ts'
import { sessionSecrets } from '../../environment.server.ts'
import { routes } from '../../routes.ts'
import { ENVIRONMENT, EVA, JAKUB, textOf } from '../../test-app.server.ts'
import {
  type Browser,
  GUEST,
  inviteeEmails,
  signedIn,
  startMeetings,
  testApp,
} from './meeting-steps.server.ts'
import {
  answerDialog,
  confirmationPath,
  meetingWithLink,
  sendDrawn,
  VISITOR,
  visitorSend,
} from './open-link-steps.server.ts'
import { VISITOR_FORM_PURPOSE } from './render-visitor.tsx'

/** One of the card's buttons after a send (`17e`). */
async function cardAction(browser: Browser, path: string, intent: string): Promise<Response> {
  let token = await browser.csrfToken(path)
  return browser.post(path, { _csrf: token, intent })
}

async function pendingCount(): Promise<number> {
  let opened = openDatabase(testApp.databaseFile)
  try {
    let result = await opened.database.exec(sql`SELECT COUNT(*) AS n FROM pending_votes`)
    return Number(result.rows?.[0]?.['n'] ?? 0)
  } finally {
    await opened.close()
  }
}

describe('A visitor through the open link (17c–17g)', () => {
  beforeEach(async () => {
    await startMeetings('visitor')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('records nothing anybody sees, sends one e-mail carrying nothing typed, and shows 17e', async () => {
    let { jakub, key, path } = await meetingWithLink()
    let before = testApp.notices.outbox.length
    let visitor = testApp.browser()
    let sent = await visitorSend(visitor, path)
    assert.equal(sent.status, 303)
    assert.equal(sent.headers.get('Location'), path)

    let card = await textOf(visitor.get(path))
    assert.match(card, /Podívejte se do e-mailu/)
    assert.match(
      card,
      /Na adresu klara\.benesova@external\.test byl odeslán e-mail s odkazem\. Otevřete ho a potvrďte svůj hlas o termínu schůzky „Redakční rada · prosinec“\./,
    )
    assert.match(card, /Poslat znovu/)
    assert.match(card, /Zadat jinou adresu/)
    /* The card once: a reload draws the empty form, and sends nothing again. */
    let again = await textOf(visitor.get(path))
    assert.match(again, /Poslat odkaz k potvrzení/)
    assert.doesNotMatch(again, /klara\.benesova/)

    assert.equal(testApp.notices.outbox.length, before + 1)
    let notice = testApp.notices.outbox.at(-1)!
    assert.equal(notice.kind, 'vote-confirmation')
    assert.equal(notice.to, VISITOR)
    assert.match(notice.idempotencyKey, new RegExp(`^${key}:vote-confirmation:[a-z0-9]{24}$`))
    assert.match(notice.link, new RegExp(`/m/${key}/i/[A-Za-z0-9_-]{43}$`))
    assert.doesNotMatch(JSON.stringify(notice), /Klára|Benešová/)

    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, GUEST])
    assert.doesNotMatch(await textOf(jakub.get(routes.meetings.show.href({ key }))), /klara/i)
  })

  it('answers an invited address as a stranger’s, with the same card and status', async () => {
    let { path } = await meetingWithLink()
    let stranger = await visitorSend(testApp.browser(), path)
    let invited = await visitorSend(testApp.browser(), path, { email: GUEST })
    assert.equal(invited.status, stranger.status)
    assert.equal(invited.headers.get('Location'), stranger.headers.get('Location'))
  })

  it('refuses each field at its place, keeping what was typed and chosen', async () => {
    let { path } = await meetingWithLink()
    let visitor = testApp.browser()
    let empty = await visitorSend(visitor, path, { email: '', name: ' ' }, ['maybe'])
    assert.equal(empty.status, 400)
    let html = await textOf(empty)
    assert.match(html, /Vyplňte jméno\./)
    assert.match(html, /Vyplňte e-mail\./)
    assert.match(html, /Vyberte jednu z možností\./)
    assert.match(html, /<input checked name="slot-[a-z0-9]+" value="maybe"/)

    let noAt = await textOf(visitorSend(visitor, path, { email: 'klara.external.test' }))
    assert.match(noAt, /Doplňte do e-mailové adresy zavináč\./)
    assert.match(noAt, /value="klara\.external\.test"/)
    assert.match(noAt, /value="Klára Benešová"/)
    let shape = await textOf(visitorSend(visitor, path, { email: 'klara@external' }))
    assert.match(shape, /Zadejte e-mail ve tvaru jan\.novak@external\.test\./)
    assert.equal(await pendingCount(), 0)
  })

  it('answers a filled honeypot or a missing stamp as sent, recording and sending nothing', async () => {
    let { path } = await meetingWithLink()
    let before = testApp.notices.outbox.length
    let bot = testApp.browser()
    let caught = await visitorSend(bot, path, { fax: '+420 777 000 000' })
    assert.equal(caught.status, 303)
    assert.match(await textOf(bot.get(path)), /Podívejte se do e-mailu/)
    let fast = await visitorSend(testApp.browser(), path, { drawnAt: '' })
    assert.equal(fast.status, 303)
    assert.equal(testApp.notices.outbox.length, before)
    assert.equal(await pendingCount(), 0)
  })

  it('refuses a second e-mail to the address within 5 minutes, the same for any address', async () => {
    let { path } = await meetingWithLink()
    await visitorSend(testApp.browser(), path)
    let again = await visitorSend(testApp.browser(), path)
    assert.equal(again.status, 429)
    let html = await textOf(again)
    assert.match(html, /Zkuste si odkaz poslat za 5 minut — limit odesílání byl vyčerpán\./)
    assert.match(html, /value="Klára Benešová"/)
    /* The message above the fields moves nothing typed between them in the browser. */
    assert.match(html, /data-rmx-key="name"/)
    assert.match(html, /data-rmx-key="email"/)
  })

  it('refuses the 21st send from one client within an hour', async () => {
    let { path } = await meetingWithLink()
    let visitor = testApp.browser()
    for (let index = 0; index < 20; index += 1) {
      assert.equal(
        (await visitorSend(visitor, path, { email: `host-${index}@external.test` })).status,
        303,
      )
    }
    let refused = await visitorSend(visitor, path, { email: 'host-21@external.test' })
    assert.equal(refused.status, 429)
    assert.match(await textOf(refused), /Z tohoto připojení už přišlo příliš mnoho žádostí\./)
  })

  it('refuses the 101st e-mail of the day for one meeting', async () => {
    let { key, path } = await meetingWithLink()
    let opened = openDatabase(testApp.databaseFile)
    try {
      for (let index = 0; index < 100; index += 1) {
        await opened.database.exec(
          sql`INSERT INTO notices (id, mail_key, meeting_key, organiser_email, kind, status, created_at)
            VALUES (${newRowId()}, ${newRowId()}, ${key}, ${JAKUB.email}, 'vote-confirmation', 'sent', ${stamp(now())})`,
        )
      }
    } finally {
      await opened.close()
    }
    let refused = await visitorSend(testApp.browser(), path)
    assert.equal(refused.status, 429)
    assert.match(
      await textOf(refused),
      /Zkuste si odkaz poslat zítra\. Pro tuto schůzku už dnes další odkaz k.potvrzení poslat nejde\./,
    )
  })

  it('refuses a send after the link was turned off, keeping the values, with 17g’s sentence', async () => {
    let { jakub, key, path } = await meetingWithLink()
    let visitor = testApp.browser()
    let html = await (await visitor.get(path)).text()
    await answerDialog(
      jakub,
      routes.meetings.askSharedOff.href({ key }),
      routes.meetings.sharedOff.href({ key }),
    )
    let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
    let ids = [...html.matchAll(/name="slot-([a-z0-9]+)"/g)].map((match) => match[1])
    let refused = await visitor.post(path, {
      _csrf: csrf,
      drawnAt: signFormStamp(
        VISITOR_FORM_PURPOSE,
        sessionSecrets(ENVIRONMENT),
        now().subtract({ hours: 1 }),
      ),
      email: VISITOR,
      intent: 'send',
      name: 'Klára Benešová',
      ...Object.fromEntries([...new Set(ids)].map((id) => [`slot-${id}`, 'yes'])),
    })
    assert.equal(refused.status, 409)
    let text = await textOf(refused)
    assert.match(text, /Otevřený odkaz na schůzku „Redakční rada · prosinec“ už je vypnutý\./)
    assert.match(text, /value="Klára Benešová"/)
  })

  it('sends again in place of the last, and goes back to the filled form for another address', async () => {
    let { path } = await meetingWithLink()
    let visitor = testApp.browser()
    await visitorSend(visitor, path, {}, ['maybe', 'no'])
    let first = confirmationPath()

    let limited = await cardAction(visitor, path, 'resend')
    assert.equal(limited.status, 429)
    let card = await textOf(limited)
    assert.match(card, /Zkuste si odkaz poslat za 5 minut — limit odesílání byl vyčerpán\./)
    assert.match(card, /Podívejte se do e-mailu/)

    let edit = await cardAction(visitor, path, 'edit')
    assert.equal(edit.status, 303)
    let form = await textOf(visitor.get(path))
    assert.match(form, /value="Klára Benešová"/)
    assert.match(form, /value="klara\.benesova@external\.test"/)
    assert.match(form, /<input checked name="slot-[a-z0-9]+" value="maybe"/)
    assert.match(form, /autofocus[^>]*name="email"|name="email"[^>]*autofocus/)

    /* Another address, sent from that form, replaces the row before it: its link opens
       nothing. */
    await sendDrawn(visitor, path, form, { email: 'klara@external.test' })
    let replaced = await testApp.browser().get(first)
    assert.equal(replaced.status, 410)
    assert.match(await textOf(replaced), /Tento už neplatí\./)
  })

  it('sends somebody signed in who posts the form to the link, which joins them', async () => {
    let { key, path } = await meetingWithLink()
    let eva = await signedIn(EVA)
    await eva.get(path)
    let posted = await eva.post(path, {
      _csrf: await eva.csrfToken(`/m/${key}`),
      email: VISITOR,
      intent: 'send',
      name: 'Klára Benešová',
    })
    assert.equal(posted.status, 303)
    assert.equal(posted.headers.get('Location'), path)
    assert.equal(await pendingCount(), 0)
  })

  it('keeps replacing the row it went back from after the edit form is refused', async () => {
    let { path } = await meetingWithLink()
    let visitor = testApp.browser()
    await visitorSend(visitor, path)
    let first = confirmationPath()
    await cardAction(visitor, path, 'edit')
    let form = await textOf(visitor.get(path))
    let refused = await sendDrawn(visitor, path, form, { email: 'klara' })
    assert.equal(refused.status, 400)
    await sendDrawn(visitor, path, await textOf(refused), {
      email: 'klara@external.test',
    })
    assert.equal((await testApp.browser().get(first)).status, 410)
  })

  it('sends a visitor’s form that lost its token back to the link', async () => {
    let { path } = await meetingWithLink()
    let refused = await testApp.browser().post(path, { _csrf: 'stale', intent: 'send' })
    assert.equal(refused.status, 303)
    assert.equal(refused.headers.get('Location'), path)
  })

  it('keeps the first link when the empty form, opened again, is sent for another address', async () => {
    let { key, path } = await meetingWithLink()
    let device = testApp.browser()
    await visitorSend(device, path)
    let first = confirmationPath()
    await visitorSend(device, path, { email: 'jana@external.test', name: 'Jana' })
    let opened = await testApp.browser().get(first)
    assert.equal(opened.status, 303)
    assert.equal(opened.headers.get('Location'), `/m/${key}`)
  })
})
