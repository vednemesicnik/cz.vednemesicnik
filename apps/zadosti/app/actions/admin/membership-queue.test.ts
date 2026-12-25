import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { after, before, describe, it } from 'remix/test'

import { createScanFiles } from '../../data/scan-files.server.ts'
import {
  kindGroups,
  membershipDetails,
  membershipScans,
  requestEvents,
  requests,
} from '../../data/schema.generated.ts'
import { fakePdf, fakePhoto } from '../../fake-declarations.server.ts'
import { wordsOf } from '../../fixtures/enrolments.ts'
import {
  ADAM,
  MEMBERSHIP_GROUP,
  requestFrom,
  startMemberships,
  upload,
  VERA,
  withDraft,
} from '../../fixtures/memberships.ts'
import { MARIE, type QueueApp } from '../../fixtures/queue-app.ts'
import { routes } from '../../routes.ts'

const { donations, enrolments, memberships, requests: pages } = routes.admin
const QUEUE = `${pages.index.href()}?kind=membership`
const NELA = 'nela.ticha@external.test'

describe('an application for membership in the queue', () => {
  let zadosti: QueueApp
  let adult: string
  let minor: string
  let reading: 'answers' | 'fails' | 'gone' = 'answers'
  let reported: unknown[] = []
  let isRemovalFailing = false
  let stored = createScanFiles(':memory:')

  before(async () => {
    zadosti = await startMemberships({
      reportError: (error) => void reported.push(error),
      scanFiles: {
        ...stored,
        read: async (id) => {
          if (reading === 'fails') throw new Error('the volume does not answer')
          return reading === 'gone' ? null : stored.read(id)
        },
        remove: async (id) => {
          if (isRemovalFailing) throw new Error('the volume does not answer')
          return stored.remove(id)
        },
      },
    })
    let empty = await wordsOf(await (await zadosti.signedIn(VERA)).get(QUEUE))
    assert.match(empty, /Žádná přihláška nečeká/)
    assert.ok(empty.includes(MEMBERSHIP_GROUP))

    await upload(await withDraft(zadosti))
    let born = Temporal.Now.plainDateISO('Europe/Prague').subtract({ years: 16 })
    let nela = await withDraft(zadosti, {
      birthDate: `${born.day}. ${born.month}. ${born.year}`,
      email: NELA,
      firstName: 'Nela',
      lastName: 'Tichá',
      phone: '',
    })
    await upload(nela, fakePhoto())
    await withDraft(zadosti, { email: 'rozepsana@external.test' })
    adult = (await requestFrom(zadosti))!.id
    minor = (await requestFrom(zadosti, NELA))!.id
  })

  after(() => zadosti.stop())

  it('lists what was sent and nothing of a draft', async () => {
    let page = await wordsOf(await (await zadosti.signedIn(VERA)).get(QUEUE))
    assert.match(page, /ŽadatelČeká od Adam Řezek adam\.rezek@external\.test .*dnes.* Nela Tichá/)
    assert.doesNotMatch(page, /rozepsana|Vyřízené/)
  })

  it('shows an adult’s details, the file of a PDF and until when it is kept', async () => {
    let page = await (
      await (await zadosti.signedIn(VERA)).get(pages.show.href({ id: adult }))
    ).text()
    assert.doesNotMatch(page, /<img [^>]*\/scan"/)
    let words = await wordsOf(new Response(page))
    let sentOn = Temporal.PlainDate.from(
      Temporal.Instant.from((await requestFrom(zadosti))!.verified_at!)
        .toZonedDateTimeISO('Europe/Prague')
        .toPlainDate(),
    )
    let deletedOn = sentOn.add({ months: 12 })
    assert.match(words, /Datum narození 14\. 5\. 2001 Adresa trvalého bydliště Květná 12/)
    assert.match(words, /Telefon 604 123 456/)
    assert.match(words, /Kód přihlášky VDM-/)
    assert.match(words, /Dokument PDF/)
    assert.match(words, /Přihláška odeslána s prohlášením.*ověřen kódem/)
    assert.ok(
      words.includes(`nejpozději ${deletedOn.day}. ${deletedOn.month}. ${deletedOn.year}. Potom`),
    )
    assert.doesNotMatch(words, /mladší 18 let|zákonného zástupce/)
  })

  it('shows a minor’s photo, and that a guardian had to sign', async () => {
    let page = await (
      await (await zadosti.signedIn(VERA)).get(pages.show.href({ id: minor }))
    ).text()
    assert.match(page, new RegExp(`<img [^>]*src="${memberships.scan.href({ id: minor })}"`))
    let words = await wordsOf(new Response(page))
    assert.match(words, /mladší 18 let/)
    assert.match(words, /Ověřte i podpis zákonného zástupce\./)
    assert.match(words, /Obrázek PNG/)
    assert.doesNotMatch(words, /Telefon/)
  })

  it('counts the age on the day of sending, whatever the day it is read', async () => {
    let request = (await requestFrom(zadosti))!
    let sentAt = Temporal.Instant.from('2026-05-13T10:00:00Z')
    await zadosti.database.update(requests, request.id, { verified_at: sentAt.toString() })
    await zadosti.database.updateMany(
      membershipDetails,
      { birth_date: '2008-05-14' },
      { where: { request_id: request.id } },
    )
    try {
      let page = await (await zadosti.signedIn(VERA)).get(pages.show.href({ id: adult }))
      assert.match(await wordsOf(page), /14\. 5\. 2008 · v den odeslání mladší 18 let/)
    } finally {
      await zadosti.database.update(requests, request.id, { verified_at: request.verified_at })
      await zadosti.database.updateMany(
        membershipDetails,
        { birth_date: '2001-05-14' },
        { where: { request_id: request.id } },
      )
    }
  })

  it('gives the scan to its group as it was uploaded, kept by nobody', async () => {
    let browser = await zadosti.signedIn(VERA)
    let photo = await browser.get(memberships.scan.href({ id: minor }))
    assert.equal(photo.status, 200)
    assert.deepEqual(new Uint8Array(await photo.arrayBuffer()), fakePhoto())
    assert.equal(photo.headers.get('Content-Type'), 'image/png')
    assert.match(photo.headers.get('Cache-Control') ?? '', /no-store/)
    assert.match(photo.headers.get('Content-Security-Policy') ?? '', /default-src 'none'/)
    assert.equal(photo.headers.get('X-Content-Type-Options'), 'nosniff')
    assert.equal(photo.headers.get('X-Robots-Tag'), 'noindex')
    assert.equal(photo.headers.get('Content-Disposition'), 'inline; filename="prohlaseni.png"')

    let sheet = await browser.get(memberships.scan.href({ id: adult }))
    assert.equal(sheet.headers.get('Content-Type'), 'application/pdf')
    assert.deepEqual(new Uint8Array(await sheet.arrayBuffer()), fakePdf())
  })

  it('shows neither the application nor the scan to anybody else, the administrator included', async () => {
    let marie = await zadosti.signedIn(MARIE)
    let stranger = zadosti.browser()
    for (let path of [pages.show.href({ id: adult }), memberships.scan.href({ id: adult })]) {
      let refused = await marie.get(path)
      assert.equal(refused.status, 404, path)
      assert.doesNotMatch(await refused.text(), /Řezek/)
      assert.equal((await stranger.get(path)).status, 303, path)
    }
    assert.equal((await marie.get(QUEUE)).status, 404)
  })

  it('asks the group again for every scan', async () => {
    let browser = await zadosti.signedIn(VERA)
    let path = memberships.scan.href({ id: adult })
    assert.equal((await browser.get(path)).status, 200)
    let group = await zadosti.database.findOne(kindGroups, { where: { kind: 'membership' } })
    /* Another kind of hers, so that she stays signed in without this one. */
    let other = { group_email: MEMBERSHIP_GROUP, id: newRowId(), kind: 'donation' }
    await zadosti.database.create(kindGroups, other)
    await zadosti.database.delete(kindGroups, group!.id)
    try {
      let refused = await browser.get(path)
      assert.equal(refused.status, 404)
      assert.match(await wordsOf(refused), /Žádost tu není/)
    } finally {
      await zadosti.database.create(kindGroups, group!)
      await zadosti.database.delete(kindGroups, other.id)
    }
  })

  it('says to try again when the scan cannot be read, and reports it', async () => {
    let browser = await zadosti.signedIn(VERA)
    try {
      for (let failure of ['fails', 'gone'] as const) {
        reading = failure
        reported = []
        let failed = await browser.get(memberships.scan.href({ id: adult }))
        assert.equal(failed.status, 500, failure)
        assert.match(await wordsOf(failed), /Zkuste prohlášení otevřít za chvíli znovu\./)
        assert.equal(reported.length, 1, failure)
      }
    } finally {
      reading = 'answers'
    }
  })

  it('takes no decision or correction of another kind', async () => {
    let browser = await zadosti.signedIn(VERA)
    let _csrf = await browser.csrfToken(QUEUE)
    let id = adult
    let gets = [
      pages.askCorrectName,
      pages.askMarkDone,
      pages.askDecline,
      donations.askSent,
      donations.askEnd,
      enrolments.askAccept,
      enrolments.askRefuse,
    ]
    for (let route of gets) assert.equal((await browser.get(route.href({ id }))).status, 404)
    let posts = [
      pages.correctName,
      pages.markDone,
      pages.decline,
      donations.markSent,
      donations.end,
      enrolments.accept,
      enrolments.refuse,
    ]
    for (let route of posts) {
      assert.equal(
        (await browser.post(route.href({ id }), { _csrf })).status,
        404,
        route.href({ id }),
      )
    }
    let resent = await browser.post(pages.resendMail.href({ id }), { _csrf })
    assert.equal(resent.headers.get('Location'), pages.show.href({ id }))
    assert.equal((await requestFrom(zadosti))?.last_name, ADAM.lastName)
    assert.equal(await zadosti.database.count(requestEvents), 0)
  })

  it('closes an application without an admission, and tells the applicant nothing', async () => {
    let browser = await zadosti.signedIn(VERA)
    await upload(await withDraft(zadosti, { email: 'uzavrena@external.test' }))
    let { id } = (await requestFrom(zadosti, 'uzavrena@external.test'))!
    let scan = (await zadosti.database.findOne(membershipScans, { where: { request_id: id } }))!
    let sent = zadosti.mailer.sent.length
    let href = memberships.close.href({ id })
    let page = await (await browser.get(pages.show.href({ id }))).text()
    assert.ok(page.includes(`href="${memberships.askClose.href({ id })}"`))

    let dialog = await wordsOf(await browser.get(memberships.askClose.href({ id })))
    assert.match(dialog, /Uzavřít přihlášku bez přijetí\? Žadatel: Adam Řezek/)
    let marie = await zadosti.signedIn(MARIE)
    let marieToken = await marie.csrfToken(`${pages.index.href()}?kind=account`)
    assert.equal((await marie.get(memberships.askClose.href({ id }))).status, 404)
    assert.equal((await marie.post(href, { _csrf: marieToken })).status, 404)
    assert.notEqual(await requestFrom(zadosti, 'uzavrena@external.test'), null)

    let _csrf = await browser.csrfToken(QUEUE)
    let closed = await browser.post(href, { _csrf })
    assert.equal(closed.status, 303)
    let queue = await wordsOf(await browser.get(closed.headers.get('Location') ?? ''))
    assert.match(queue, /Přihláška je smazaná\./)
    assert.doesNotMatch(queue, /uzavrena@external/)
    assert.equal(await requestFrom(zadosti, 'uzavrena@external.test'), null)
    assert.equal(await stored.read(scan.id), null)
    assert.equal(zadosti.mailer.sent.length, sent)

    let late = await browser.post(href, { _csrf })
    assert.equal(late.status, 303)
    assert.match(
      await wordsOf(await browser.get(late.headers.get('Location') ?? '')),
      /Přihláška už je vyřízená\./,
    )
    assert.equal((await browser.get(memberships.askClose.href({ id }))).status, 404)
  })

  it('closes an application whose declaration cannot be removed, and reports it', async () => {
    let browser = await zadosti.signedIn(VERA)
    await upload(await withDraft(zadosti, { email: 'uzavrena@external.test' }))
    let { id } = (await requestFrom(zadosti, 'uzavrena@external.test'))!
    isRemovalFailing = true
    reported = []
    try {
      let _csrf = await browser.csrfToken(QUEUE)
      let closed = await browser.post(memberships.close.href({ id }), { _csrf })
      assert.equal(closed.status, 303)
      assert.equal(reported.length, 1)
      assert.equal(await requestFrom(zadosti, 'uzavrena@external.test'), null)
      assert.match(await wordsOf(await browser.get(QUEUE)), /Přihláška je smazaná\./)
    } finally {
      isRemovalFailing = false
    }
  })

  it('says which e-mail did not go, and how one that is gone went', async () => {
    let browser = await zadosti.signedIn(VERA)
    let applicant = await withDraft(zadosti, { email: 'bez.posty@external.test' })
    zadosti.mailer.fail(true)
    try {
      await upload(applicant)
    } finally {
      zadosti.mailer.fail(false)
    }
    let { id } = (await requestFrom(zadosti, 'bez.posty@external.test'))!
    let words = await wordsOf(await browser.get(pages.show.href({ id })))
    assert.match(words, /Nepodařilo se odeslat upozornění na přihlášku/)
    assert.match(words, /Nepodařilo se odeslat potvrzení, že přihláška přišla/)

    await zadosti.database.delete(requests, id)
    for (let path of [pages.show.href({ id }), memberships.scan.href({ id })]) {
      let gone = await browser.get(path)
      assert.equal(gone.status, 404)
      assert.match(
        await wordsOf(gone),
        /Žádost tu není .*Přihlášky do spolku tu po zapsání přijetí ani po uzavření bez přijetí nezůstávají\./,
      )
    }

    let second = { group_email: MEMBERSHIP_GROUP, id: newRowId(), kind: 'donation' }
    await zadosti.database.create(kindGroups, second)
    let page = await (await browser.get(pages.show.href({ id }))).text()
    await zadosti.database.delete(kindGroups, second.id)
    assert.match(page, /<a [^>]*href="\/"/)
    assert.match(
      await wordsOf(new Response(page)),
      /potvrzení o daru se mažou\. Přihlášky do spolku tu po zapsání přijetí/,
    )
  })
})
