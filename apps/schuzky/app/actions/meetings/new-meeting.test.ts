import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { hashToken } from '../../data/meetings.server.ts'
import { guestLinks, notices } from '../../data/schema.generated.ts'
import { routes } from '../../routes.ts'
import { EVA, JAKUB, textOf } from '../../test-app.server.ts'
import { partlySentMessage, sentMessage } from './invitation-text.ts'
import {
  assertSays,
  create,
  GUEST,
  inDays,
  inviteeEmails,
  KAREL,
  keyOf,
  members,
  onDatabase,
  organiser,
  RADA,
  signedIn,
  startMeetings,
  testApp,
  WEB,
} from './meeting-steps.server.ts'
import { noticeCapMessage } from './new-meeting-text.ts'

describe('Nová schůzka (12a–12c)', () => {
  beforeEach(async () => {
    await startMeetings('meetings')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('shows the form to an organiser, and the way to it from /', async () => {
    let jakub = await organiser()
    assert.match(await textOf(jakub.get(routes.home.href())), /href="\/new"[^>]*>Nová schůzka/)
    let html = await textOf(jakub.get(routes.meetings.new.href()))
    assert.match(html, /<h1[^>]*>Nová schůzka<\/h1>/)
    assert.match(html, /Lidé a skupiny/)
    assert.match(html, /Pozvaní vidí, jak hlasovali ostatní/)
    assert.match(html, /<input name="votes_visible"[^>]* checked \/>/)
    assert.match(html, /Po založení začne aplikace rozesílat e-mailové pozvánky\./)
  })

  it('answers 403 to anybody on the domain outside an organiser group, and sends the signed-out to sign in', async () => {
    let eva = await signedIn(EVA)
    assert.doesNotMatch(await textOf(eva.get(routes.home.href())), /Nová schůzka/)
    assert.equal((await eva.get(routes.meetings.new.href())).status, 403)
    assert.equal((await eva.get(`${routes.meetings.directory.href()}?q=red`)).status, 403)
    let token = await eva.csrfToken(routes.home.href())
    let refused = await eva.post(routes.meetings.create.href(), { _csrf: token, title: 'x' })
    assert.equal(refused.status, 403)

    let nobody = testApp.browser()
    let response = await nobody.get(routes.meetings.new.href())
    assert.equal(response.status, 303)
    assert.match(
      response.headers.get('Location') ?? '',
      /^\/sign-in\/google\?silent=1&redirectTo=%2Fnew/,
    )
  })

  it('saves the meeting, expands the group once and invites everybody but the organiser', async () => {
    let jakub = await organiser()
    let response = await create(jakub)
    assert.equal(response.status, 303)
    let key = keyOf(response)
    assert.notEqual(key, '')

    // Redakční rada's six others, Karel and the typed guest; Jakub is in the group too.
    let outbox = testApp.notices.outbox.filter((notice) => notice.kind === 'invitation')
    assert.equal(testApp.notices.outbox.length, 8)
    assert.equal(
      outbox.some((notice) => notice.to === JAKUB.email),
      false,
    )
    for (let notice of outbox) {
      assert.equal(notice.kind, 'invitation')
      assert.equal(notice.organiser.email, JAKUB.email)
      assert.equal(notice.meeting.title, 'Redakční rada · prosinec')
      assert.deepEqual(notice.meeting.slots, [`${inDays(7)}T18:00`, `${inDays(14)}T18:00`])
      assert.match(notice.idempotencyKey, new RegExp(`^${key}:invitation:[a-z0-9]{24}$`))
    }

    // A guest, typed or from the group, gets a personal link, stored only hashed.
    let guests = outbox
      .filter((notice) => notice.isGuest)
      .map((notice) => notice.to)
      .sort()
    assert.deepEqual(guests, [GUEST, 'petra.dvorakova@external.test'])
    await onDatabase(async (database) => {
      for (let notice of outbox) {
        let token = /\/m\/[^/]+\/i\/([A-Za-z0-9_-]+)$/.exec(notice.link)?.[1]
        if (!notice.isGuest) {
          assert.equal(notice.link, `http://127.0.0.1:44310/m/${key}`)
          continue
        }
        assert.ok(token)
        assert.equal(
          await database.count(guestLinks, { where: { token_hash: hashToken(token) } }),
          1,
        )
      }
      let written = await database.findMany(notices)
      assert.equal(written.length, outbox.length)
      assert.ok(written.every((notice) => notice.status === 'sent'))
    })

    let page = await textOf(jakub.get(`/m/${key}`))
    assert.match(page, /Pozvánky odešly 8 lidem\./)
    assert.match(page, /<h1[^>]*>Redakční rada · prosinec<\/h1>/)
    assert.match(page, /Organizujete vy/)
    assert.match(page, /1,5 hodiny/)

    // The group changes after saving: the meeting does not.
    let before = await inviteeEmails(key)
    testApp.directory.join(RADA, 'nova.clenka@vednemesicnik.test')
    assert.deepEqual(await inviteeEmails(key), before)
    assert.equal(before.length, 9)
    assert.equal(before[0], JAKUB.email)
  })

  it('creates one meeting for a form sent twice', async () => {
    let jakub = await organiser()
    let html = await (await jakub.get(routes.meetings.new.href())).text()
    let submission = /name="submission" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
    let first = await create(jakub, { submission })
    let second = await create(jakub, { submission })
    assert.equal(keyOf(first), keyOf(second))
    assert.equal(testApp.notices.outbox.length, 8)
  })

  it('refuses a group off the allow-list, even one sent by hand', async () => {
    let jakub = await organiser()
    let response = await create(jakub, { group: 'sefredakce@vednemesicnik.test' })
    assert.equal(response.status, 400)
    assert.match(
      await textOf(response),
      /Odeberte z pozvaných skupinu „sefredakce@vednemesicnik\.test“\. Tuto skupinu nelze pozvat\./,
    )
    assert.equal(testApp.notices.outbox.length, 0)
  })

  it('treats a group typed as a person as a group: expanded when allowed, refused when not', async () => {
    let jakub = await organiser()
    let refused = await create(jakub, { group: [], invitee: ['sefredakce@vednemesicnik.test'] })
    assert.equal(refused.status, 400)
    assert.match(await textOf(refused), /Tuto skupinu nelze pozvat\./)

    let saved = await create(jakub, { group: [], invitee: [WEB] })
    assert.equal(saved.status, 303)
    let sentTo = testApp.notices.outbox.map((notice) => notice.to)
    assert.ok(!sentTo.includes(WEB))
    assert.ok(sentTo.includes('karel.cerny@vednemesicnik.test'))
  })

  it('refuses a group that brings nobody but the organiser', async () => {
    let jakub = await organiser()
    testApp.directory.setMembers(WEB, [JAKUB.email])
    let response = await create(jakub, { group: WEB, invitee: [] })
    assert.equal(response.status, 400)
    assertSays(
      await textOf(response),
      'Pozvěte kromě sebe aspoň jednoho člověka. Z vybrané skupiny není koho dalšího pozvat.',
    )

    testApp.directory.setMembers(RADA, [])
    let empty = await create(jakub, { group: [WEB, RADA], invitee: [] })
    assert.equal(empty.status, 400)
    assertSays(
      await textOf(empty),
      'Pozvěte kromě sebe aspoň jednoho člověka. Z vybraných skupin není koho dalšího pozvat.',
    )

    /* The open link may bring somebody, so the meeting stands without an invitee. */
    let open = await create(jakub, { group: WEB, invitee: [], open_link: 'on' })
    assert.equal(open.status, 303)
  })

  it('draws a group typed as a person back as a counted group when the save is refused', async () => {
    let jakub = await organiser()
    testApp.directory.setMembers(WEB, members(59))
    let response = await create(jakub, { group: [], invitee: [WEB, GUEST] })
    assert.equal(response.status, 400)
    let html = await textOf(response)
    assert.match(html, /Snižte počet pozvaných na 60 nebo méně\./)
    assert.match(html, /59 lidí/)
    assert.match(html, /name="group" type="hidden" value="web@vednemesicnik\.test"/)
  })

  it('counts the 60 after a group expands', async () => {
    let jakub = await organiser()
    testApp.directory.setMembers(WEB, members(59))
    let response = await create(jakub, { group: WEB, invitee: [GUEST] })
    assert.equal(response.status, 400)
    assert.match(await textOf(response), /Snižte počet pozvaných na 60 nebo méně\./)
    assert.equal(testApp.notices.outbox.length, 0)
  })

  it('refuses a save that would pass 300 e-mails a day, with what is left', async () => {
    let jakub = await organiser()
    testApp.directory.setMembers(WEB, members(59))
    for (let index = 0; index < 5; index++) {
      assert.equal((await create(jakub, { group: WEB, invitee: [] })).status, 303)
    }
    let response = await create(jakub, { group: WEB, invitee: [] })
    assert.equal(response.status, 429)
    assert.match(
      (await textOf(response)).replaceAll('\u00a0', ' '),
      new RegExp(noticeCapMessage(5).replaceAll('\u00a0', ' ').replace(/[.]/g, '\\.')),
    )
    assert.equal(testApp.notices.outbox.length, 295)
  })

  it('comes back from a refusal with its groups counted and focus on the first error', async () => {
    let jakub = await organiser()
    let response = await create(jakub, { title: '' })
    assert.equal(response.status, 400)
    let html = await textOf(response)
    assert.match(html, /7 lidí/)
    assert.match(
      html,
      /<input[^>]*autofocus[^>]*name="title"|<input[^>]*name="title"[^>]*autofocus/,
    )
    assert.equal(html.match(/autofocus/g)?.length, 1)
  })

  it('saves nothing while the directory cannot expand a group, and says so once, over the form', async () => {
    let jakub = await organiser()
    testApp.directory.setMode('unavailable')
    let response = await create(jakub)
    assert.equal(response.status, 400)
    let html = await textOf(response)
    assert.match(
      html,
      /Zkuste schůzku založit později nebo místo skupiny zadejte e-mailové adresy jednotlivých lidí\. Adresář spolku teď není dostupný\./,
    )
    assert.doesNotMatch(html, /Zadejte e-mailovou adresu ručně\./)
    // Without a group, typed addresses still save.
    let typed = await create(jakub, { group: [], invitee: [GUEST] })
    assert.equal(typed.status, 303)
  })

  it('comes back with every refusal at its field, and what was sent kept', async () => {
    let jakub = await organiser()
    let response = await create(jakub, {
      deadline: inDays(20),
      group: [],
      invitee: [],
      slot_day: [inDays(-1)],
      slot_time: ['18:00'],
      title: '',
    })
    assert.equal(response.status, 400)
    let html = await textOf(response)
    assert.match(html, /Napište název schůzky\./)
    assert.match(html, /Pozvěte kromě sebe aspoň jednoho člověka nebo skupinu\./)
    assert.match(html, /Zvolte budoucí termín\./)
    assert.match(html, new RegExp(`value="${inDays(20)}"`))
  })

  it('focuses the date’s own field, or the dates as a group when there is none (`12f`)', async () => {
    let jakub = await organiser()
    let refused = async (dates: Record<string, string[]>) => {
      let response = await create(jakub, { group: [], invitee: [GUEST], ...dates })
      assert.equal(response.status, 400)
      let html = await textOf(response)
      assert.equal(html.match(/autofocus/g)?.length, 1)
      return html
    }
    let twice = await refused({
      slot_day: [inDays(7), inDays(7)],
      slot_time: ['18:00', '18:00'],
    })
    assert.match(twice, /<input(?=[^>]*id="slot-day-1")[^>]*autofocus/)
    let without = await refused({ slot_day: [''], slot_time: [''] })
    assert.match(without, /<fieldset(?=[^>]*id="slots")[^>]*autofocus/)
  })

  it('refuses the eleventh meeting of the day with the warning over the form', async () => {
    let jakub = await organiser()
    for (let index = 0; index < 10; index += 1) {
      assert.equal((await create(jakub, { group: [], invitee: [GUEST] })).status, 303)
    }
    let response = await create(jakub, { group: [], invitee: [GUEST] })
    assert.equal(response.status, 429)
    assert.match(
      await textOf(response),
      /Další schůzku můžete založit zítra\. Dnes jste už založili 10 schůzek\./,
    )
  })

  it('keeps the meeting when an invitation fails, records it and reports no address', async () => {
    let jakub = await organiser()
    testApp.notices.setMode('fails')
    let response = await create(jakub, { group: [], invitee: [GUEST, KAREL] })
    assert.equal(response.status, 303)
    let key = keyOf(response)
    let page = await textOf(jakub.get(`/m/${key}`))
    assert.match(page, /Schůzka je založená\. Odeslání žádné z pozvánek se nepodařilo potvrdit\./)

    let written = await onDatabase((database) => database.findMany(notices))
    assert.deepEqual(
      written.map((notice) => notice.status),
      ['failed', 'failed'],
    )
    assert.equal(testApp.errors.length, 2)
    for (let { error } of testApp.errors) {
      let message = String(error)
      assert.match(message, new RegExp(key))
      assert.equal(message.includes(GUEST) || message.includes(KAREL), false)
    }
  })
})

describe('the words of saving (pstomi96)', () => {
  let plain = (text: string) => text.replaceAll('\u00a0', ' ')

  it('counts invitations in the right form, 21 and 22 included', () => {
    assert.equal(
      plain(noticeCapMessage(1)),
      'Pozvěte méně lidí nebo schůzku založte zítra. Dnes můžete poslat ještě 1 pozvánku.',
    )
    assert.match(plain(noticeCapMessage(3)), /ještě 3 pozvánky\.$/)
    assert.match(plain(noticeCapMessage(22)), /ještě 22 pozvánek\.$/)
    assert.equal(
      plain(noticeCapMessage(0)),
      'Schůzku založte zítra. Dnes už za vás aplikace odeslala 300 e-mailů.',
    )
  })

  it('says first what failed, then what left', () => {
    assert.equal(sentMessage(1), 'Pozvánka odešla jednomu člověku.')
    assert.equal(sentMessage(8), 'Pozvánky odešly 8 lidem.')
    assert.equal(
      plain(partlySentMessage(6, 2)),
      'U 2 pozvánek se nepodařilo potvrdit odeslání. Pozvánky odešly 6 lidem.',
    )
    assert.equal(
      plain(partlySentMessage(1, 1)),
      'U 1 pozvánky se nepodařilo potvrdit odeslání. Pozvánka odešla jednomu člověku.',
    )
    assert.equal(
      plain(partlySentMessage(0, 3)),
      'Schůzka je založená. Odeslání žádné z pozvánek se nepodařilo potvrdit.',
    )
  })
})
