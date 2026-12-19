import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import type { MembershipAnswer } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { createSignedInUntilCookie } from '../../auth/session.server.ts'
import { stamp } from '../../domain/time.ts'
import { createTestApp, seedAdmin, TEST_ENVIRONMENT } from '../../test-app.server.ts'

function locationOf(response: Response): URL {
  return new URL(response.headers.get('Location') ?? '', 'http://localhost')
}

/** The text of the page's Callout, or `null` when it has none. */
function calloutOf(html: string): { isError: boolean; text: string } | null {
  let match = /<div data-callout="" data-tone="(\w+)"[^>]*>(.*?)<\/div>/s.exec(html)
  if (match === null) return null
  let text = (match[2] ?? '').replace(/<[^>]+>/g, '').trim()
  return { isError: match[1] === 'error', text }
}

describe('sign-in page', () => {
  it('draws 10a: the card, the one way in and the hint, nothing under the title', async () => {
    let app = await createTestApp()
    try {
      let response = await app.browser().get('/sign-in?redirectTo=%2Fsettings')
      let html = await response.text()

      assert.equal(response.status, 200)
      assert.match(html, /<div data-has-wordmark="" data-solo-card=""/)
      assert.match(html, /<h1 [^>]*>Přihlášení do Publikace<\/h1>/)
      assert.ok(
        /href="\/sign-in\/google\?redirectTo=%2Fsettings"[^>]*>Přihlásit se přes Google<\/a>/.test(
          html,
        ),
      )
      assert.ok(html.includes('S\u00a0účtem @vednemesicnik.test, který má přístup do Publikace.'))
      // The client runtime must leave the way to Google to the browser.
      assert.ok(/<a [^>]*data-rmx-document[^>]*>Přihlásit se přes Google<\/a>/.test(html))
      assert.equal(calloutOf(html), null)
      assert.ok(!html.includes('data-solo-card-text'), 'no sentence under the title')
    } finally {
      await app.close()
    }
  })

  it('says each refusal in the words of 10a, expiry as information', async () => {
    let app = await createTestApp()
    try {
      let browser = app.browser()
      let messages: Record<string, { isError: boolean; text: string }> = {
        domain: {
          isError: true,
          text: 'Vyberte účet Google, který spolek založil na doméně @vednemesicnik.test.',
        },
        expired: {
          isError: false,
          text: 'Přihlášení vypršelo. Přihlaste se znovu a\u00a0pokračujte tam, kde jste skončili.',
        },
        oauth: { isError: true, text: 'Zkuste přihlášení přes Google znovu.' },
        unavailable: {
          isError: true,
          text: 'Zkuste se přihlásit za chvíli znovu. Přístup se teď nepodařilo ověřit.',
        },
      }

      for (let [error, expected] of Object.entries(messages)) {
        let html = await (await browser.get(`/sign-in?error=${error}`)).text()
        assert.deepEqual(calloutOf(html), expected)
      }
      assert.equal(calloutOf(await (await browser.get('/sign-in?error=whatever')).text()), null)
    } finally {
      await app.close()
    }
  })

  it('sends somebody already signed in where they were going', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')
      let browser = app.browser()
      await browser.signInAs('marie@vednemesicnik.test')

      let response = await browser.get('/sign-in?redirectTo=%2Fsettings')
      assert.equal(response.status, 303)
      assert.equal(locationOf(response).pathname, '/settings')
      for (let foreign of [
        '//external.test',
        '/\\external.test',
        '/\\/external.test',
        '/\texternal.test',
        'https://external.test',
        '/..//external.test',
        '/.//external.test',
        '/a/..//external.test',
        '/%2e%2e//external.test',
      ]) {
        let response = await browser.get(`/sign-in?redirectTo=${encodeURIComponent(foreign)}`)
        assert.equal(locationOf(response).href, 'http://localhost/', foreign)
      }
    } finally {
      await app.close()
    }
  })

  it('starts Google with the account chooser and the domain as a hint', async () => {
    let app = await createTestApp()
    try {
      let response = await app.browser().get('/sign-in/google?redirectTo=%2Fsettings')
      let location = locationOf(response)

      assert.equal(response.status, 302)
      assert.equal(location.host, 'accounts.google.com')
      assert.equal(location.searchParams.get('prompt'), 'select_account')
      assert.equal(location.searchParams.get('hd'), 'vednemesicnik.test')
      assert.equal(
        location.searchParams.get('redirect_uri'),
        'http://localhost:44100/sign-in/google/callback',
      )
    } finally {
      await app.close()
    }
  })
})

describe('expiry', () => {
  it('tells an expired sign-in from a first visit and from one ended early', async () => {
    let app = await createTestApp()
    try {
      let marker = createSignedInUntilCookie(TEST_ENVIRONMENT)
      let browser = app.browser()

      browser.setCookie(
        await marker.serialize(stamp(Temporal.Now.instant().subtract({ hours: 1 }))),
      )
      let expired = locationOf(await browser.get('/settings'))
      assert.equal(expired.searchParams.get('error'), 'expired')
      assert.equal(expired.searchParams.get('redirectTo'), '/settings')
      // Said once.
      assert.equal(locationOf(await browser.get('/settings')).searchParams.get('error'), null)

      browser.setCookie(await marker.serialize(stamp(Temporal.Now.instant().add({ hours: 1 }))))
      assert.equal(locationOf(await browser.get('/settings')).searchParams.get('error'), null)
    } finally {
      await app.close()
    }
  })

  it('brings a form sent after expiry back to the page it was sent from', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')
      let browser = app.browser()
      await browser.signInAs('marie@vednemesicnik.test')
      let token = /name="_csrf" type="hidden" value="([^"]+)"/.exec(
        await (await browser.get('/settings')).text(),
      )?.[1]
      assert.ok(token !== undefined)

      // The page keeps its token, but the session behind it, token and all, has expired.
      await app.database.exec(sql`UPDATE sessions SET expires_at = ${'2000-01-01T00:00:00.000Z'}`)
      browser.setCookie(
        await createSignedInUntilCookie(TEST_ENVIRONMENT).serialize(
          stamp(Temporal.Now.instant().subtract({ hours: 1 })),
        ),
      )

      let response = await browser.post(
        '/settings/access',
        { _csrf: token, email: 'eva@vednemesicnik.test', kind: 'account' },
        '/settings?x=1',
      )
      assert.equal(response.status, 303)
      assert.equal(locationOf(response).pathname, '/sign-in')
      assert.equal(locationOf(response).searchParams.get('error'), 'expired')
      assert.equal(locationOf(response).searchParams.get('redirectTo'), '/settings?x=1')

      /* From a refused add form, drawn at its action, it is Nastavení again: the action has no
         page. The expiry was told once already, so this time nothing is said. */
      let again = await browser.post(
        '/settings/access',
        { _csrf: token, email: 'eva@vednemesicnik.test', kind: 'account' },
        '/settings/access',
      )
      assert.equal(locationOf(again).pathname, '/sign-in/google')
      assert.equal(locationOf(again).searchParams.get('redirectTo'), '/settings')
    } finally {
      await app.close()
    }
  })
})

describe('the ten-minute check', () => {
  it('refreshes a group’s name whenever the service names it', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')
      await app.directory.addGroup(
        'marie@vednemesicnik.test',
        'vybor@vednemesicnik.test',
        'Výbor redakce',
        Temporal.Now.instant(),
      )
      app.setMembership('vybor@vednemesicnik.test', () => ({
        displayName: null,
        groupName: 'Výbor redakce 2026',
        status: 'member',
      }))
      let browser = app.browser()
      await browser.signInAs('jan@vednemesicnik.test', 'Jan Novák', 0)
      assert.equal((await browser.get('/')).status, 200)
      assert.equal((await app.directory.listGroups())[0]?.name, 'Výbor redakce 2026')

      // An answer without a name keeps the one already stored.
      app.setMembership('vybor@vednemesicnik.test', () => ({
        displayName: null,
        groupName: null,
        status: 'member',
      }))
      await browser.get('/')
      assert.equal((await app.directory.listGroups())[0]?.name, 'Výbor redakce 2026')
    } finally {
      await app.close()
    }
  })

  it('signs out a member dropped from the group, keeping the address for the message', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')
      await app.directory.addGroup(
        'marie@vednemesicnik.test',
        'vybor@vednemesicnik.test',
        null,
        Temporal.Now.instant(),
      )
      app.setMembership('vybor@vednemesicnik.test', () => ({
        groupName: null,
        status: 'not-member',
      }))
      let browser = app.browser()
      await browser.signInAs('jan@vednemesicnik.test', 'Jan Novák', 0)

      let refused = locationOf(await browser.get('/'))
      assert.equal(refused.searchParams.get('error'), 'notlisted')

      let html = await (await browser.get(refused.pathname + refused.search)).text()
      assert.equal(
        calloutOf(html)?.text,
        'Požádejte šéfredakci o\u00a0kontakt na správce Publikace. Účet jan@vednemesicnik.test nemá přístup.',
      )
      app.setMembership('vybor@vednemesicnik.test', () => ({
        displayName: null,
        groupName: null,
        status: 'member',
      }))
      assert.equal((await browser.get('/')).status, 303, 'the sign-in is gone, not paused')
    } finally {
      await app.close()
    }
  })

  it('refuses while the service is down, and remembers nothing', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')
      await app.directory.addGroup(
        'marie@vednemesicnik.test',
        'vybor@vednemesicnik.test',
        null,
        Temporal.Now.instant(),
      )
      app.setMembership('vybor@vednemesicnik.test', () => ({ status: 'unavailable' }))
      let browser = app.browser()
      await browser.signInAs('jan@vednemesicnik.test', 'Jan Novák', 0)

      assert.equal(locationOf(await browser.get('/')).searchParams.get('error'), 'unavailable')

      app.setMembership('vybor@vednemesicnik.test', () => ({
        displayName: 'Jan Novák',
        groupName: null,
        status: 'member',
      }))
      assert.equal((await browser.get('/')).status, 200)
    } finally {
      await app.close()
    }
  })

  it('lets a named account through without the service', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')
      let browser = app.browser()
      await browser.signInAs('marie@vednemesicnik.test', 'Marie Horáková', 0)

      assert.equal((await browser.get('/')).status, 200)
    } finally {
      await app.close()
    }
  })
})

const MINUTE = 60 * 1000

/** A membership service whose answers the test hands over when it chooses, counting each ask. */
function heldService() {
  let pending: ((answer: MembershipAnswer) => void)[] = []
  let onAsk: (() => void)[] = []
  let service = {
    answer(answer: MembershipAnswer) {
      for (let resolve of pending.splice(0)) resolve(answer)
    },
    asked: 0,
    ask: () =>
      new Promise<MembershipAnswer>((resolve) => {
        service.asked += 1
        pending.push(resolve)
        for (let wake of onAsk.splice(0)) wake()
      }),
    /** Settles once the service has been asked. */
    whenAsked: () =>
      service.asked > 0 ? Promise.resolve() : new Promise<void>((wake) => onAsk.push(wake)),
  }
  return service
}

/** An app with Jan in the group Výbor, signed in on an answer that came seven minutes ago. */
async function signedInSevenMinutesAgo() {
  let app = await createTestApp()
  await seedAdmin(app, 'marie@vednemesicnik.test')
  await app.directory.addGroup(
    'marie@vednemesicnik.test',
    'vybor@vednemesicnik.test',
    null,
    Temporal.Now.instant(),
  )
  let browser = app.browser()
  await browser.signInAs(
    'jan@vednemesicnik.test',
    'Jan Novák',
    Date.now() + 3 * MINUTE,
    { isEditor: true, isProofreader: false },
    Date.now() - 7 * MINUTE,
  )
  return { app, browser }
}

describe('the re-check in the background', () => {
  it('lets an answer five to ten minutes old through at once and asks once meanwhile', async () => {
    let { app, browser } = await signedInSevenMinutesAgo()
    try {
      let service = heldService()
      app.setMembership('vybor@vednemesicnik.test', service.ask)

      assert.equal((await browser.get('/')).status, 200)
      assert.equal((await browser.get('/')).status, 200)
      assert.equal(service.asked, 1)

      service.answer({ displayName: 'Jan Novák', groupName: null, status: 'member' })
      await app.accessRechecks.idle()

      // The fresh answer went into the session, so the next request has nothing to ask.
      assert.equal((await browser.get('/')).status, 200)
      await app.accessRechecks.idle()
      assert.equal(service.asked, 1)
    } finally {
      await app.close()
    }
  })

  it('waits for the service once the answer is ten minutes old', async () => {
    let { app, browser } = await signedInSevenMinutesAgo()
    try {
      await browser.signInAs('jan@vednemesicnik.test', 'Jan Novák', 0)
      let service = heldService()
      app.setMembership('vybor@vednemesicnik.test', service.ask)

      let isAnswered = false
      let page = browser.get('/').then((response) => {
        isAnswered = true
        return response
      })
      await service.whenAsked()
      await new Promise((resolve) => setImmediate(resolve))
      assert.equal(isAnswered, false)

      service.answer({ displayName: 'Jan Novák', groupName: null, status: 'member' })
      assert.equal((await page).status, 200)
    } finally {
      await app.close()
    }
  })

  it('refuses the next request on a no from the background, keeping the address', async () => {
    let { app, browser } = await signedInSevenMinutesAgo()
    try {
      app.setMembership('vybor@vednemesicnik.test', () => ({
        groupName: null,
        status: 'not-member',
      }))

      assert.equal((await browser.get('/')).status, 200)
      await app.accessRechecks.idle()

      let refused = locationOf(await browser.get('/'))
      assert.equal(refused.searchParams.get('error'), 'notlisted')
      let html = await (await browser.get(refused.pathname + refused.search)).text()
      assert.ok(calloutOf(html)?.text.includes('jan@vednemesicnik.test'))
    } finally {
      await app.close()
    }
  })

  it('refuses it still after a save of the session loaded before the answer came', async () => {
    let { app, browser } = await signedInSevenMinutesAgo()
    try {
      app.setMembership('vybor@vednemesicnik.test', () => ({
        groupName: null,
        status: 'not-member',
      }))
      let email = 'jan@vednemesicnik.test'
      let before = await app.database.exec(sql`SELECT data FROM sessions WHERE email = ${email}`)
      let data = (before.rows?.[0] as { data: string } | undefined)?.data ?? ''

      assert.equal((await browser.get('/')).status, 200)
      await app.accessRechecks.idle()
      // A request that loaded the session before the answer saves it as it loaded it.
      await app.database.exec(sql`UPDATE sessions SET data = ${data} WHERE email = ${email}`)

      assert.equal(locationOf(await browser.get('/')).searchParams.get('error'), 'notlisted')
    } finally {
      await app.close()
    }
  })

  it('refuses every browser of the address on that no, and lets a sign-in after it through', async () => {
    let { app, browser } = await signedInSevenMinutesAgo()
    try {
      let other = app.browser()
      await other.signInAs(
        'jan@vednemesicnik.test',
        'Jan Novák',
        Date.now() + 9 * MINUTE,
        { isEditor: true, isProofreader: false },
        Date.now() - MINUTE,
      )
      app.setMembership('vybor@vednemesicnik.test', () => ({
        groupName: null,
        status: 'not-member',
      }))

      assert.equal((await browser.get('/')).status, 200)
      await app.accessRechecks.idle()
      assert.equal(locationOf(await other.get('/')).searchParams.get('error'), 'notlisted')

      // Added to the group again and signed in afresh: the old no is older than this sign-in.
      app.setMembership('vybor@vednemesicnik.test', () => ({
        displayName: 'Jan Novák',
        groupName: null,
        status: 'member',
      }))
      await new Promise((resolve) => setTimeout(resolve, 2))
      let again = app.browser()
      await again.signInAs('jan@vednemesicnik.test', 'Jan Novák', Date.now() + 10 * MINUTE)
      assert.equal((await again.get('/')).status, 200)
    } finally {
      await app.close()
    }
  })

  it('keeps the roles it has when the background gets no answer', async () => {
    let { app, browser } = await signedInSevenMinutesAgo()
    try {
      app.setMembership('vybor@vednemesicnik.test', () => ({ status: 'unavailable' }))

      assert.equal((await browser.get('/')).status, 200)
      await app.accessRechecks.idle()
      assert.equal((await browser.get('/')).status, 200)
    } finally {
      await app.close()
    }
  })
})

describe('sign-out', () => {
  it('leaves with POST and lands on 10b with the time', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')
      let browser = app.browser()
      await browser.signInAs('marie@vednemesicnik.test')
      let before = browser.cookie('publikace_session')

      let response = await browser.post('/sign-out', {}, '/')
      assert.equal(response.status, 303)
      assert.equal(response.headers.get('Location'), '/sign-in?signed-out=1')
      assert.notEqual(browser.cookie('publikace_session'), before, 'the id is rotated')

      let html = await (await browser.get('/sign-in?signed-out=1')).text()
      assert.match(html, /<h1 [^>]*>Jste odhlášeni<\/h1>/)
      assert.ok(
        /Odhlášeno (?:ve |v\u00a0)\d{1,2}:\d{2}\. Na sdíleném počítači se ještě odhlaste z\u00a0účtu Google\./.test(
          html,
        ),
      )
      assert.ok(/<a [^>]*href="\/sign-in\/google"[^>]*>Přihlásit se znovu<\/a>/.test(html))
      assert.ok(
        /<a [^>]*href="https:\/\/accounts.google.com\/Logout"[^>]*>Odhlásit i\u00a0účet Google<\/a>/.test(
          html,
        ),
      )

      // A reload keeps the state and loses the time.
      let again = await (await browser.get('/sign-in?signed-out=1')).text()
      assert.ok(/<p data-solo-card-text=""[^>]*>Na sdíleném počítači/.test(again))
      assert.equal((await browser.get('/')).status, 303)
    } finally {
      await app.close()
    }
  })

  it('refuses a form sent without the token', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, 'marie@vednemesicnik.test')
      let browser = app.browser()
      await browser.signInAs('marie@vednemesicnik.test')

      let response = await browser.post('/sign-out', { _csrf: 'forged' }, '/')
      assert.equal(response.status, 403)
      assert.equal((await browser.get('/')).status, 200)
    } finally {
      await app.close()
    }
  })
})
