import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { requestEvents, requests } from '../../data/schema.generated.ts'
import { enrol, EVA, JAN, startEnrolments } from '../../fixtures/enrolments.ts'
import { MARIE, type QueueApp } from '../../fixtures/queue-app.ts'
import { routes } from '../../routes.ts'

const { requests: pages, settings } = routes.admin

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
  it('is shown to its group, with nothing of an account’s steps', () =>
    withEnrolment(async (zadosti, id) => {
      let browser = await zadosti.signedIn(EVA)
      let list = await (await browser.get(pages.index.href())).text()
      assert.match(list, /Přihlášky do redakce/)
      assert.match(list, /Jan Kovář/)

      let page = await (await browser.get(pages.show.href({ id }))).text()
      assert.match(page, /Psaní reportáží/)
      assert.doesNotMatch(page, /Navržená adresa|Admin konzol|Opravit jméno|Zamítnout/)
    }))

  it('takes none of the account’s actions', () =>
    withEnrolment(async (zadosti, id) => {
      let browser = await zadosti.signedIn(EVA)
      let _csrf = await browser.csrfToken(pages.index.href())
      let mailed = zadosti.mailer.sent.length
      for (let path of [pages.askCorrectName, pages.askMarkDone, pages.askDecline]) {
        assert.equal((await browser.get(path.href({ id }))).status, 404, path.href({ id }))
      }
      let posts: [string, Record<string, string>][] = [
        [pages.correctName.href({ id }), { firstName: 'Jiné', lastName: 'Jméno' }],
        [pages.markDone.href({ id }), {}],
        [pages.decline.href({ id }), { reason: 'Nehledáme.' }],
        [pages.resendMail.href({ id }), {}],
      ]
      for (let [path, fields] of posts) {
        let answer = await browser.post(path, { _csrf, ...fields })
        assert.equal(answer.status, 404, path)
      }
      let request = await zadosti.database.find(requests, id)
      assert.equal(request?.done_at, null)
      assert.equal(request?.declined_at, null)
      assert.equal(request?.last_name, JAN.lastName)
      assert.equal(await zadosti.database.count(requestEvents), 0)
      assert.equal(zadosti.mailer.sent.length, mailed)
    }))

  it('is hidden from the administrator, who sets its group in Settings', () =>
    withEnrolment(async (zadosti, id) => {
      let browser = await zadosti.signedIn(MARIE)
      assert.equal((await browser.get(pages.show.href({ id }))).status, 404)
      assert.equal((await browser.get('/requests?kind=enrolment')).status, 404)

      let page = (await (await browser.get(settings.index.href())).text()).replaceAll('\u00a0', ' ')
      assert.match(page, /Přihlášky do redakce/)
      assert.match(page, /nové ověřené žádosti o přijetí do redakce\./)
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
