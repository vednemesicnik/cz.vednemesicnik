import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'
import { FAKE_ENVELOPE_SECRET } from '@vednemesicnik/server-kit/fake-envelope-secret.ts'
import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { STAMP_FIELD } from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'

import { FORM_STAMP_PURPOSE } from './domain/request-form.ts'
import { type Environment, sessionSecrets } from './environment.server.ts'
import { CONTROLS_PATH, createFakeApp, FAKE_ACCOUNTS, type FakeApp } from './fake-app.server.ts'

const ENVIRONMENT: Environment = {
  APP_ORIGIN: 'http://127.0.0.1:44210',
  DATABASE_PATH: './db/never-opened.sqlite',
  NODE_ENV: 'test',
}

let fakeApp: FakeApp

function fetchPath(path: string) {
  return fakeApp.fetch(new Request(new URL(path, 'http://127.0.0.1:44210')))
}

describe('the fake app', () => {
  before(async () => {
    fakeApp = await createFakeApp(ENVIRONMENT)
  })

  after(async () => {
    await fakeApp.close()
  })

  it('answers its controls itself', async () => {
    let response = await fetchPath(CONTROLS_PATH)

    assert.equal(response.status, 200)
    assert.match(await response.text(), /Žádosti on fakes/)
  })

  it('passes every other path to the app', async () => {
    let response = await fetchPath('/form/account')

    assert.equal(response.status, 200)
    assert.match(await response.text(), /<title>Žádost o účet · Žádosti<\/title>/)
  })

  it('lists the codes it sent and fails e-mails on demand', async () => {
    let form = new URLSearchParams({
      email: 'petr.maly@external.test',
      firstName: 'Petr',
      role: 'member',
      lastName: 'Malý',
      /* Drawn an hour ago, so the honeypot takes it for a person's. */
      [STAMP_FIELD]: signFormStamp(
        FORM_STAMP_PURPOSE,
        sessionSecrets(ENVIRONMENT),
        Temporal.Now.instant().subtract({ hours: 1 }),
      ),
    })
    let sent = await fakeApp.fetch(
      new Request('http://127.0.0.1:44210/form/account', {
        body: form,
        headers: { Origin: 'http://127.0.0.1:44210' },
        method: 'POST',
      }),
    )
    assert.equal(sent.status, 303)
    let controls = await (await fetchPath(CONTROLS_PATH)).text()
    assert.match(controls, /<code>petr\.maly@external\.test<\/code>:/)
    assert.match(controls, /<a href="\/_fake\/mail\/0">Kód [A-Z0-9]{8}<\/a>/)

    let shown = await fetchPath(`${CONTROLS_PATH}/mail/0`)
    assert.equal(shown.status, 200)
    assert.match(await shown.text(), /<title>Kód [A-Z0-9]{8}<\/title>/)
    assert.equal((await fetchPath(`${CONTROLS_PATH}/mail/1`)).status, 404)

    let failing = await fakeApp.fetch(
      new Request(`http://127.0.0.1:44210${CONTROLS_PATH}/mail`, {
        body: new URLSearchParams({ fail: 'yes' }),
        method: 'POST',
      }),
    )
    assert.equal(failing.status, 303)
    assert.match(await (await fetchPath(CONTROLS_PATH)).text(), /<strong>fails<\/strong>/)
  })

  it('answers e-mails slowly on demand and leaves the failing switch as it was', async () => {
    let failSwitch = /name="fail" value="(yes|no)"/
    let failingBefore = (await (await fetchPath(CONTROLS_PATH)).text()).match(failSwitch)?.[1]
    let slowing = await fakeApp.fetch(
      new Request(`http://127.0.0.1:44210${CONTROLS_PATH}/mail`, {
        body: new URLSearchParams({ slow: 'yes' }),
        method: 'POST',
      }),
    )
    assert.equal(slowing.status, 303)
    let controls = await (await fetchPath(CONTROLS_PATH)).text()
    assert.match(controls, /takes <strong>2 s<\/strong>/)
    assert.match(controls, /name="slow" value="no"/)
    assert.equal(controls.match(failSwitch)?.[1], failingBefore)

    await fakeApp.fetch(
      new Request(`http://127.0.0.1:44210${CONTROLS_PATH}/mail`, {
        body: new URLSearchParams({ slow: 'no' }),
        method: 'POST',
      }),
    )
    assert.match(await (await fetchPath(CONTROLS_PATH)).text(), /answered at once/)
  })

  it('asks the status API as Schůzky would and shows the answer', async () => {
    let asked = await fakeApp.fetch(
      new Request(`http://127.0.0.1:44210${CONTROLS_PATH}/status`, {
        body: new URLSearchParams({ email: 'nikdo@external.test' }),
        method: 'POST',
      }),
    )
    assert.equal(asked.status, 303)
    let controls = await (await fetchPath(CONTROLS_PATH)).text()
    assert.match(controls, /<code>nikdo@external\.test<\/code> → 200/)
    assert.match(controls, /\{&quot;ok&quot;:true,&quot;pending&quot;:false\}/)
  })

  it('seeds a waiting request through the form and its code', async () => {
    await fakeApp.fetch(
      new Request(`http://127.0.0.1:44210${CONTROLS_PATH}/mail`, {
        body: new URLSearchParams({ fail: 'no' }),
        method: 'POST',
      }),
    )
    let seeded = await fakeApp.fetch(
      new Request(`http://127.0.0.1:44210${CONTROLS_PATH}/request`, { method: 'POST' }),
    )
    assert.equal(seeded.status, 303)
    assert.match(
      await (await fetchPath(CONTROLS_PATH)).text(),
      /Tereza Vlková \(tereza\.vlkova@external\.test\) waits\./,
    )

    await fakeApp.fetch(
      new Request(`http://127.0.0.1:44210${CONTROLS_PATH}/status`, {
        body: new URLSearchParams({ email: 'tereza.vlkova@external.test' }),
        method: 'POST',
      }),
    )
    assert.match(await (await fetchPath(CONTROLS_PATH)).text(), /&quot;pending&quot;:true/)
  })

  it('opens the applicant’s page from Schůzky with no way back', async () => {
    let body = await (await fetchPath('/form/account?from=schuzky')).text()
    assert.match(body, /name="from" type="hidden" value="schuzky"|type="hidden" name="from"/)
    assert.doesNotMatch(body, /Zpět do Schůzek/)
  })

  it('answers Portál’s fake with the requests waiting, for the administrator alone', async () => {
    let ask = async (email: string) => {
      let envelope = signEnvelope(
        FAKE_ENVELOPE_SECRET,
        JSON.stringify({ email }),
        Math.floor(Date.now() / 1000),
      )
      let response = await fakeApp.fetch(
        new Request('http://127.0.0.1:44210/api/v1/portal/waiting', {
          body: JSON.stringify(envelope),
          method: 'POST',
        }),
      )
      assert.equal(response.status, 200)
      return ((await response.json()) as { cards: { href: string; kind: string }[] }).cards
    }
    let [card, ...rest] = await ask(FAKE_ACCOUNTS.administrator.email)
    assert.equal(card?.kind, 'requests')
    assert.equal(card?.href, 'http://127.0.0.1:44210/requests?kind=account')
    assert.deepEqual(rest, [])
    assert.deepEqual(await ask(FAKE_ACCOUNTS.member.email), [])
  })

  it('prints the addresses on its own origin', () => {
    assert.deepEqual(fakeApp.addresses(), {
      admin: 'http://127.0.0.1:44210/requests',
      app: 'http://127.0.0.1:44210/form/account',
      controls: 'http://127.0.0.1:44210/_fake',
    })
  })
})
