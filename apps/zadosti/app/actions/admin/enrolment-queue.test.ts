import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createEnrolmentStore } from '../../data/enrolments.server.ts'
import { requestEvents, requests } from '../../data/schema.generated.ts'
import { enrol, EVA, JAN, startEnrolments, wordsOf } from '../../fixtures/enrolments.ts'
import { MARIE, type QueueApp } from '../../fixtures/queue-app.ts'
import { routes } from '../../routes.ts'

const { enrolments, requests: pages, settings } = routes.admin

async function withEnrolment(
  test: (zadosti: QueueApp, id: string) => Promise<void>,
): Promise<void> {
  let zadosti = await startEnrolments()
  try {
    await enrol(zadosti)
    let request = await zadosti.database.findOne(requests, { where: { contact_email: JAN.email } })
    await test(zadosti, request!.id)
  } finally {
    await zadosti.stop()
  }
}

describe('an enrolment in the queue', () => {
  it('is shown to its group with every way to reach the applicant', () =>
    withEnrolment(async (zadosti, id) => {
      let browser = await zadosti.signedIn(EVA)
      let list = await wordsOf(await browser.get('/requests?kind=enrolment'))
      assert.match(list, /ZájemceČeká od Jan Kovář jan\.kovar@external\.test/)
      assert.match(list, /dnes/)

      let response = await browser.get(pages.show.href({ id }))
      let page = await response.text()
      assert.match(page, /href="tel:\+420604123456"/)
      assert.match(page, /href="mailto:jan\.kovar@external\.test"/)
      assert.match(
        page,
        /<a (?=[^>]*href="https:\/\/wa\.me\/420604123456")(?=[^>]*rel="noopener noreferrer")/,
      )
      let words = await wordsOf(new Response(page))
      assert.match(words, /Oblast zájmu Psaní reportáží, občas focení\./)
      assert.match(words, /Před rozhodnutím se se zájemcem spojte\./)
      assert.doesNotMatch(words, /Navržená adresa|Admin konzol|Zamítnout|žádost/)
    }))

  it('says what each empty filter is for', () =>
    withEnrolment(async (zadosti) => {
      let browser = await zadosti.signedIn(EVA)
      let accepted = await wordsOf(await browser.get('/requests?kind=enrolment&state=done'))
      assert.match(accepted, /Žádné rozhodnutí o přijetí/)
      let refused = await wordsOf(await browser.get('/requests?kind=enrolment&state=declined'))
      assert.match(refused, /Žádné rozhodnutí o nepřijetí Vyřízené přihlášky tu zůstávají/)
    }))

  it('takes neither of the account’s decisions', () =>
    withEnrolment(async (zadosti, id) => {
      let browser = await zadosti.signedIn(EVA)
      let _csrf = await browser.csrfToken(pages.index.href())
      let mailed = zadosti.mailer.sent.length
      for (let path of [pages.askMarkDone, pages.askDecline]) {
        assert.equal((await browser.get(path.href({ id }))).status, 404, path.href({ id }))
      }
      let posts: [string, Record<string, string>][] = [
        [pages.markDone.href({ id }), {}],
        [pages.decline.href({ id }), { reason: 'Nehledáme.' }],
      ]
      for (let [path, fields] of posts) {
        let answer = await browser.post(path, { _csrf, ...fields })
        assert.equal(answer.status, 404, path)
      }
      let request = await zadosti.database.find(requests, id)
      assert.equal(request?.done_at, null)
      assert.equal(request?.declined_at, null)
      assert.equal(await zadosti.database.count(requestEvents), 0)
      assert.equal(zadosti.mailer.sent.length, mailed)
    }))

  it('has its name corrected, as one line and no longer than the roster takes', () =>
    withEnrolment(async (zadosti, id) => {
      let browser = await zadosti.signedIn(EVA)
      let dialog = await browser.get(pages.askCorrectName.href({ id }))
      assert.match(await wordsOf(dialog), /U lidí, kteří už v soupisce jsou, se zveřejní jméno/)
      let _csrf = await browser.csrfToken(pages.index.href())
      let send = (firstName: string) =>
        browser.post(pages.correctName.href({ id }), { _csrf, firstName, lastName: 'Kovář' })

      let long = await send('J'.repeat(50))
      assert.equal(long.status, 422)
      assert.match(await wordsOf(long), /49/)

      assert.equal((await send('Jan   Matěj')).status, 303)
      let words = await wordsOf(await browser.get(pages.show.href({ id })))
      assert.match(words, /Jméno je opravené\./)
      assert.match(words, /Opraveno jméno z Jan Kovář/)
      let request = await zadosti.database.find(requests, id)
      assert.equal(request?.first_name, 'Jan Matěj')
      assert.equal(request?.proposed_address, null)
    }))

  it('keeps its name while an acceptance is unconfirmed', () =>
    withEnrolment(async (zadosti, id) => {
      await createEnrolmentStore(zadosti.database).noteAttempt(id, Temporal.Now.instant())
      let browser = await zadosti.signedIn(EVA)
      let asked = await browser.get(pages.askCorrectName.href({ id }))
      assert.equal(asked.headers.get('Location'), pages.show.href({ id }))
      let _csrf = await browser.csrfToken(pages.index.href())
      let sent = await browser.post(pages.correctName.href({ id }), {
        _csrf,
        firstName: 'Jiné',
        lastName: 'Jméno',
      })
      assert.equal(sent.status, 303)
      assert.match(
        await wordsOf(await browser.get(pages.show.href({ id }))),
        /Jméno se nezměnilo\. Přijetí zatím není potvrzené\./,
      )
      assert.equal((await zadosti.database.find(requests, id))?.first_name, JAN.firstName)
    }))

  it('keeps its decisions from whoever does not decide enrolments', () =>
    withEnrolment(async (zadosti, id) => {
      let browser = await zadosti.signedIn(MARIE)
      let _csrf = await browser.csrfToken(settings.index.href())
      for (let path of [enrolments.askAccept, enrolments.askRefuse]) {
        assert.equal((await browser.get(path.href({ id }))).status, 404)
      }
      for (let path of [enrolments.accept, enrolments.refuse]) {
        assert.equal((await browser.post(path.href({ id }), { _csrf })).status, 404)
      }
    }))

  it('says why one is gone, with the way back to the queue', () =>
    withEnrolment(async (zadosti, id) => {
      let browser = await zadosti.signedIn(EVA)
      await zadosti.database.delete(requests, id)
      let gone = await browser.get(pages.show.href({ id }))
      assert.equal(gone.status, 404)
      let page = await gone.text()
      assert.match(page, /href="\/requests\?kind=enrolment/)
      assert.match(
        await wordsOf(new Response(page)),
        /Žádost tu není .*Přihlášky do redakce se mažou šest měsíců/,
      )
    }))

  it('is hidden from the administrator, who sets its group in Settings', () =>
    withEnrolment(async (zadosti, id) => {
      let browser = await zadosti.signedIn(MARIE)
      assert.equal((await browser.get(pages.show.href({ id }))).status, 404)
      assert.equal((await browser.get('/requests?kind=enrolment')).status, 404)

      let page = (await (await browser.get(settings.index.href())).text()).replaceAll('\u00a0', ' ')
      assert.match(page, /Přihlášky do redakce/)
      assert.match(page, /nové ověřené žádosti o přijetí do redakce\./)
      assert.match(page, /Odpovědi zájemců chodí na /)
      let dialog = await (await browser.get(settings.askGroup.href({ kind: 'enrolment' }))).text()
      assert.match(dialog.replaceAll('\u00a0', ' '), /Skupina pro přihlášky do redakce/)
    }))

  it('has no row in Settings without a roster to write to', async () => {
    let zadosti = await startEnrolments({
      environment: { ROSTER_SOURCE_SECRET: '', ROSTER_SOURCE_URL: '' },
    })
    try {
      let browser = await zadosti.signedIn(MARIE)
      let page = await (await browser.get(settings.index.href())).text()
      assert.doesNotMatch(page, /redakce/)
      assert.equal((await browser.get(settings.askGroup.href({ kind: 'enrolment' }))).status, 404)
    } finally {
      await zadosti.stop()
    }
  })
})
