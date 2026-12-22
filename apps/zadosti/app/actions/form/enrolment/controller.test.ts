import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import {
  HONEYPOT_FIELD,
  STAMP_FIELD,
} from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'
import { after, before, describe, it } from 'remix/test'

import { enrolmentDetails, requestEvents, requests } from '../../../data/schema.generated.ts'
import { FORM_STAMP_PURPOSE } from '../../../domain/request-form.ts'
import { sessionSecrets } from '../../../environment.server.ts'
import {
  enrol,
  ENROLMENT_GROUP,
  enrolmentForm,
  JAN,
  JAN_DATA,
  startEnrolments,
} from '../../../fixtures/enrolments.ts'
import {
  ENVIRONMENT,
  isInFiles,
  lastCodeTo,
  ORIGIN,
  type QueueApp,
} from '../../../fixtures/queue-app.ts'
import { sweepUnverified } from '../../../jobs/unverified-sweep.server.ts'
import { routes } from '../../../routes.ts'

const { enrolment } = routes.form

/** The page as a person reads it: no ties of Czech typography, no breaks inside an address. */
async function textOf(response: Response): Promise<string> {
  return plain(await response.text())
}

function plain(page: string): string {
  return page.replaceAll('\u00a0', ' ').replaceAll(/<wbr ?\/?>|<\/?span[^>]*>/g, '')
}

/** What the page shows, without the markup, whose element ids are new each time. */
function shown(body: string): string {
  return body.replaceAll(/<script[\s\S]*?<\/script>|<[^>]+>/g, ' ')
}

describe('the enrolment’s form', () => {
  let zadosti: QueueApp

  before(async () => {
    zadosti = await startEnrolments()
  })

  after(() => zadosti.stop())

  it('draws five fields and what happens to the data, kept by nobody and out of search', async () => {
    let response = await zadosti.browser().get(enrolment.index.href())
    let body = await textOf(response)

    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.match(body, /<meta content="noindex" name="robots"/)
    assert.match(body, /<input(?=[^>]*name="phone")(?=[^>]*type="tel")(?=[^>]*autocomplete="tel")/)
    assert.doesNotMatch(body, /maxlength/i)
    assert.match(body, /vám je alespoň 15 let/)
    assert.match(body, /spojení s vámi a k vyřízení přihlášky/)
    assert.match(body, /se smaže 6 měsíců po rozhodnutí/)
    assert.match(body, /se vaše jméno objeví na webu/)
    assert.match(body, /zůstanete i po odchodu, dokud nepožádáte o smazání/)
    assert.match(body, /udaje@vednemesicnik\.test/)
  })

  it('takes an enrolment to the page after the code, and tells the group with no data', async () => {
    let page = plain(await enrol(zadosti))
    assert.match(page, /Přihláška je odeslaná/)
    assert.match(page, /Výsledek se odešle na jan\.kovar@external\.test, i když/)
    assert.match(page, /href="https:\/\/vednemesicnik\.cz"/)

    let request = await zadosti.database.findOne(requests, { where: { contact_email: JAN.email } })
    assert.equal(request?.kind, 'enrolment')
    assert.notEqual(request?.verified_at, null)
    assert.equal(request?.message, JAN.interest)
    let details = await zadosti.database.findOne(enrolmentDetails, {
      where: { request_id: request!.id },
    })
    assert.equal(details?.phone, JAN.phone)

    let notices = zadosti.mailer.sent.filter((message) => message.to === ENROLMENT_GROUP)
    assert.equal(notices.length, 1)
    let notice = notices[0]!
    assert.equal(notice.subject, 'Nová přihláška do redakce')
    assert.equal(notice.replyTo, undefined)
    assert.ok(
      notice.htmlBody.includes(ORIGIN + routes.admin.requests.show.href({ id: request!.id })),
    )
    assert.doesNotMatch(JSON.stringify(notice), JAN_DATA)
    let code = zadosti.mailer.sent.find((message) => message.to === JAN.email)
    assert.doesNotMatch(code?.htmlBody ?? '', JAN_DATA)
    assert.equal(
      zadosti.mailer.sent.some((message) => message.to === 'marie.horakova@vednemesicnik.test'),
      false,
    )
  })

  it('says that one already waits only after the code, and starts no second', async () => {
    let email = 'dvakrat@external.test'
    let first = zadosti.browser()
    let firstSent = await first.post(enrolment.create.href(), enrolmentForm({ email }))
    let firstCode = await textOf(await first.get(enrolment.code.href()))
    await first.post(enrolment.verify.href(), { code: lastCodeTo(zadosti.mailer, email) })

    let second = zadosti.browser()
    let secondSent = await second.post(
      enrolment.create.href(),
      enrolmentForm({ email, phone: '+420 777 123 456' }),
    )
    let secondCode = await textOf(await second.get(enrolment.code.href()))
    assert.equal(secondSent.status, firstSent.status)
    assert.equal(secondSent.headers.get('Location'), firstSent.headers.get('Location'))
    assert.equal(shown(secondCode), shown(firstCode))
    assert.match(shown(secondCode), /Odeslat přihlášku/)
    assert.doesNotMatch(shown(secondCode), /čeká/)

    await second.post(enrolment.verify.href(), { code: lastCodeTo(zadosti.mailer, email) })
    let page = await textOf(await second.get(enrolment.sent.href()))
    assert.match(page, /Přihláška už čeká/)
    assert.match(page, /Další přihláška nevznikla\. Platí údaje z první přihlášky\./)
    let [kept, ...rest] = await zadosti.database.findMany(requests, {
      where: { contact_email: email },
    })
    assert.deepEqual(rest, [])
    let details = await zadosti.database.findOne(enrolmentDetails, {
      where: { request_id: kept!.id },
    })
    assert.equal(details?.phone, JAN.phone)
  })

  it('names every field to mend, keeps what was typed and focuses the first', async () => {
    let sent = zadosti.mailer.sent.length
    let response = await zadosti.browser().post(
      enrolment.create.href(),
      enrolmentForm({
        email: 'jan',
        firstName: 'J'.repeat(50),
        interest: 'a'.repeat(1001),
        lastName: '',
        phone: '604 123',
      }),
    )
    let body = await textOf(response)

    assert.equal(response.status, 422)
    assert.match(body, /Zkraťte jméno na nejvýš 49 znaků\./)
    assert.match(body, /Napište příjmení\./)
    assert.match(body, /Napište platnou e-mailovou adresu\./)
    assert.match(body, /ve tvaru 604 123 456 nebo \+420 604 123 456\./)
    assert.match(body, /Zkraťte text na nejvýš 1 000 znaků\./)
    assert.ok(body.includes('a'.repeat(1001)))
    assert.equal(body.match(/autofocus/g)?.length, 1)
    assert.match(body, /<input(?=[^>]*autofocus)(?=[^>]*name="firstName")/)
    assert.equal(zadosti.mailer.sent.length, sent)
  })

  it('answers a bot as an applicant while doing nothing', async () => {
    let stored = await zadosti.database.count(requests)
    let sent = zadosti.mailer.sent.length
    let bot = await zadosti
      .browser()
      .post(
        enrolment.create.href(),
        enrolmentForm({ [HONEYPOT_FIELD]: '123', email: 'robot@external.test' }),
      )
    assert.equal(bot.status, 303)
    assert.equal(await zadosti.database.count(requests), stored)
    assert.equal(zadosti.mailer.sent.length, sent)
  })

  it('fills the form in again from an unverified enrolment, for somebody who mends it', async () => {
    let browser = zadosti.browser()
    await browser.post(enrolment.create.href(), enrolmentForm({ email: 'oprava@external.test' }))
    let body = await textOf(await browser.get(enrolment.index.href()))
    assert.match(body, /value="604 123 456"/)
    assert.match(body, /value="Kovář"/)
    assert.match(body, /Psaní reportáží, občas focení\./)
  })

  it('takes twenty forms an hour from one network, where another kind takes ten', async () => {
    let browser = zadosti.browser()
    for (let index = 0; index < 20; index += 1) {
      let email = `trida${index}@external.test`
      let sent = await browser.post(enrolment.create.href(), enrolmentForm({ email }))
      assert.equal(sent.status, 303, email)
    }
    let account = await browser.post(routes.form.account.create.href(), {
      email: 'petr.maly@external.test',
      firstName: 'Petr',
      lastName: 'Malý',
      role: 'member',
      [STAMP_FIELD]: signFormStamp(
        FORM_STAMP_PURPOSE,
        sessionSecrets(ENVIRONMENT),
        Temporal.Now.instant().subtract({ hours: 1 }),
      ),
    })
    assert.equal(account.status, 429)
    let refused = await browser.post(
      enrolment.create.href(),
      enrolmentForm({ email: 'trida20@external.test' }),
    )
    assert.equal(refused.status, 429)
    let body = await textOf(refused)
    assert.match(body, /Z tohoto připojení už přišlo příliš mnoho žádostí/)
    assert.match(body, /value="604 123 456"/)
  })

  it('keeps the enrolment when the notice fails, and writes it into the history', async () => {
    let browser = zadosti.browser()
    let email = 'bez.upozorneni@external.test'
    await browser.post(enrolment.create.href(), enrolmentForm({ email }))
    zadosti.mailer.fail(true)
    try {
      let verified = await browser.post(enrolment.verify.href(), {
        code: lastCodeTo(zadosti.mailer, email),
      })
      assert.equal(verified.headers.get('Location'), enrolment.sent.href())
    } finally {
      zadosti.mailer.fail(false)
    }
    let request = await zadosti.database.findOne(requests, { where: { contact_email: email } })
    let events = await zadosti.database.findMany(requestEvents, {
      where: { request_id: request!.id },
    })
    assert.deepEqual(
      events.map(({ kind, mail }) => ({ kind, mail })),
      [{ kind: 'mail_failed', mail: 'notice' }],
    )
  })

  it('deletes an unverified enrolment with its phone once its day is over', async () => {
    let email = 'nikdy@external.test'
    let phone = '+421 905 000 111'
    await zadosti.browser().post(enrolment.create.href(), enrolmentForm({ email, phone }))
    assert.equal(await isInFiles(zadosti, phone), true)
    await sweepUnverified(zadosti.database, Temporal.Now.instant().add({ hours: 25 }))
    assert.equal(await zadosti.database.count(requests, { where: { contact_email: email } }), 0)
    assert.equal(await zadosti.database.count(enrolmentDetails, { where: { phone } }), 0)
    assert.equal(await isInFiles(zadosti, phone), false)
    assert.equal(await isInFiles(zadosti, email), false)
  })
})

describe('the enrolment’s form while the kind is closed', () => {
  async function answersNotFound(zadosti: QueueApp) {
    let browser = zadosti.browser()
    for (let path of [enrolment.index.href(), enrolment.code.href(), enrolment.sent.href()]) {
      assert.equal((await browser.get(path)).status, 404, path)
    }
    for (let path of [enrolment.create.href(), enrolment.verify.href(), enrolment.resend.href()]) {
      assert.equal((await browser.post(path, enrolmentForm())).status, 404, path)
    }
    assert.equal(await zadosti.database.count(requests), 0)
    assert.equal(zadosti.mailer.sent.length, 0)
  }

  it('answers 404 on every address without a group', async () => {
    let zadosti = await startEnrolments({ hasGroup: false })
    try {
      await answersNotFound(zadosti)
    } finally {
      await zadosti.stop()
    }
  })

  it('answers 404 without a roster to write to, though the kind has a group', async () => {
    let zadosti = await startEnrolments({
      environment: { ROSTER_SOURCE_SECRET: '', ROSTER_SOURCE_URL: '' },
    })
    try {
      await answersNotFound(zadosti)
      /* A missing roster closes the enrolments alone. */
      let account = await zadosti.browser().get(routes.form.account.index.href())
      assert.equal(account.status, 200)
    } finally {
      await zadosti.stop()
    }
  })
})
