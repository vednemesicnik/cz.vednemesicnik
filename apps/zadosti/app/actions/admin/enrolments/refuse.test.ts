import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createEnrolmentStore } from '../../../data/enrolments.server.ts'
import { requests } from '../../../data/schema.generated.ts'
import {
  enrol,
  enrolmentId,
  EVA,
  JAN,
  startEnrolments,
  wordsOf,
} from '../../../fixtures/enrolments.ts'
import type { QueueApp } from '../../../fixtures/queue-app.ts'
import { createFakeRoster, type FakeRoster } from '../../../roster/fake-roster.server.ts'
import { routes } from '../../../routes.ts'

const { enrolments, requests: pages } = routes.admin
const REASON = 'Teď nikoho nepřibíráme.\nOzvěte se v září.'

type Meeting = {
  browser: Awaited<ReturnType<QueueApp['signedIn']>>
  fake: FakeRoster
  id: string
  refuse(reason?: string): Promise<Response>
  /** An acceptance sent `ago`, which the roster wrote or never got. */
  attempt(ago: Temporal.DurationLike, isWritten: boolean): Promise<void>
  zadosti: QueueApp
}

async function meeting(test: (met: Meeting) => Promise<void>): Promise<void> {
  let fake = createFakeRoster()
  let zadosti = await startEnrolments({ roster: fake.roster })
  try {
    await enrol(zadosti)
    let id = await enrolmentId(zadosti)
    let browser = await zadosti.signedIn(EVA)
    let _csrf = await browser.csrfToken(pages.index.href())
    await test({
      async attempt(ago, isWritten) {
        await createEnrolmentStore(zadosti.database).noteAttempt(
          id,
          Temporal.Now.instant().subtract(ago),
        )
        if (!isWritten) return
        await fake.roster.accept({
          acceptedBy: { email: EVA.email, name: EVA.name },
          email: JAN.email,
          name: 'Jan Kovář',
          personId: null,
          requestId: id,
          roleIds: [],
          seenPersonIds: [],
        })
      },
      browser,
      fake,
      id,
      refuse: (reason = REASON) => browser.post(enrolments.refuse.href({ id }), { _csrf, reason }),
      zadosti,
    })
  } finally {
    await zadosti.stop()
  }
}

function decisionMails({ mailer }: QueueApp) {
  return mailer.sent.filter(({ subject }) => subject === 'Vaše přihláška do redakce')
}

describe('refusing an enrolment', () => {
  it('stores the reason and sends it word for word, without asking the roster', () =>
    meeting(async ({ browser, fake, id, refuse, zadosti }) => {
      fake.setMode('silent')
      let dialog = await wordsOf(await browser.get(enrolments.askRefuse.href({ id })))
      assert.match(dialog, /Rozhodnutí ani důvod nejde později změnit\./)

      assert.equal((await refuse()).headers.get('Location'), pages.show.href({ id }))
      let page = await wordsOf(await browser.get(pages.show.href({ id })))
      assert.match(page, /Rozhodnutí o nepřijetí je zapsané a e-mail byl odeslán\./)
      assert.match(page, /Nepřijato/)
      assert.match(page, /Důvod nepřijetí Teď nikoho nepřibíráme\. Ozvěte se v září\./)
      let [mail] = decisionMails(zadosti)
      assert.equal(mail?.replyTo, 'redakce@vednemesicnik.test')
      assert.match(mail?.htmlBody ?? '', /Teď nikoho nepřibíráme\.<br>Ozvěte se v září\./)
    }))

  it('asks for the reason', () =>
    meeting(async ({ refuse, zadosti }) => {
      let answer = await refuse(' ')
      assert.equal(answer.status, 422)
      assert.match(await wordsOf(answer), /Napište důvod pro zájemce\./)
      assert.deepEqual(decisionMails(zadosti), [])
    }))

  it('never refuses somebody already on the roster: it leads to finishing the acceptance', () =>
    meeting(async ({ attempt, browser, id, refuse, zadosti }) => {
      await attempt({ hours: 1 }, true)
      let finish = `${enrolments.askAccept.href({ id })}?from=refuse`
      let asked = await browser.get(enrolments.askRefuse.href({ id }))
      assert.equal(asked.headers.get('Location'), finish)
      assert.match(await wordsOf(await browser.get(finish)), /Nepřijmout už nejde/)

      assert.equal((await refuse()).headers.get('Location'), finish)
      /* Opened from the second page of the queue, it keeps the way back there (`24c`). */
      let paged = await browser.get(`${enrolments.askRefuse.href({ id })}?page=2&state=waiting`)
      assert.equal(
        paged.headers.get('Location'),
        `${enrolments.askAccept.href({ id })}?page=2&state=waiting&from=refuse`,
      )
      let request = await zadosti.database.find(requests, id)
      assert.equal(request?.declined_at, null)
      assert.equal(request?.done_at, null)
      assert.deepEqual(decisionMails(zadosti), [])
    }))

  it('waits until an unconfirmed acceptance can no longer land', () =>
    meeting(async ({ attempt, browser, id, refuse, zadosti }) => {
      await attempt({ minutes: 3 }, false)
      let asked = await wordsOf(await browser.get(enrolments.askRefuse.href({ id })))
      assert.match(
        asked,
        /Nepřijmout teď nejde Zkuste to po \d+:\d\d\. V Publikaci zatím přijetí není zapsané, ale ještě se může zapsat\. Přihláška čeká dál\./,
      )
      let answer = await refuse()
      assert.equal(answer.status, 200)
      let words = await wordsOf(answer)
      assert.match(words, /Nepřijetí se nezapsalo a e-mail neodešel\. Důvod zůstal vyplněný\./)
      assert.match(words, /Teď nikoho nepřibíráme\./)
      assert.equal((await zadosti.database.find(requests, id))?.declined_at, null)

      await attempt({ minutes: 7 }, false)
      assert.equal((await refuse()).status, 303)
      assert.notEqual((await zadosti.database.find(requests, id))?.declined_at, null)
    }))

  it('is an ordinary one again once an acceptance was never written', () =>
    meeting(async ({ attempt, browser, fake, id, refuse }) => {
      let page = async () => wordsOf(await browser.get(pages.show.href({ id })))
      for (let ask of [enrolments.askAccept, enrolments.askRefuse]) {
        await attempt({ minutes: 3 }, false)
        await browser.get(ask.href({ id }))
        assert.match(await page(), /Přijetí není potvrzené/)

        await attempt({ minutes: 7 }, false)
        await browser.get(ask.href({ id }))
        assert.doesNotMatch(await page(), /Přijetí není potvrzené/)
        assert.match(await page(), /Opravit jméno/)
      }
      fake.setMode('silent')
      assert.equal((await refuse()).status, 303)
    }))

  it('waits while the roster does not say what became of the acceptance', () =>
    meeting(async ({ attempt, browser, fake, id, refuse }) => {
      await attempt({ hours: 1 }, false)
      fake.setMode('silent')
      assert.match(
        await wordsOf(await browser.get(enrolments.askRefuse.href({ id }))),
        /Není jasné, zda se dřívější přijetí zapsalo\. Přihláška čeká dál\./,
      )
      assert.equal((await refuse()).status, 200)
    }))

  it('refuses somebody the roster has erased since', () =>
    meeting(async ({ attempt, fake, id, refuse, zadosti }) => {
      await attempt({ hours: 1 }, true)
      fake.eraseAccepted()
      assert.equal((await refuse()).status, 303)
      assert.notEqual((await zadosti.database.find(requests, id))?.declined_at, null)
    }))
})
