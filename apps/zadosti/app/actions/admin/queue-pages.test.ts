import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { FakeAccount } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { after, describe, it } from 'remix/test'

import {
  donationDetails,
  enrolmentDetails,
  kindGroups,
  membershipDetails,
  membershipScans,
  requests,
} from '../../data/schema.generated.ts'
import { ROSTER } from '../../fixtures/enrolments.ts'
import { MARIE, type QueueApp, startQueueApp } from '../../fixtures/queue-app.ts'
import { routes } from '../../routes.ts'

/* The pages of the four queues and the way back from a request to its place in one (`24c`). */

const GROUP = 'vyrizuji-vse@vednemesicnik.test'
const JANA: FakeAccount = {
  email: 'jana.novakova@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Jana Nováková',
}
const KINDS = ['account', 'donation', 'enrolment', 'membership'] as const
type Kind = (typeof KINDS)[number]

const FIRST_AT = Temporal.Instant.from('2026-12-01T08:00:00Z')

const started: QueueApp[] = []

after(async () => {
  for (let zadosti of started.splice(0)) await zadosti.stop()
})

/** An app whose queue of `kind` Jana decides, with `count` requests waiting, an hour after another. */
async function queueOf(kind: Kind, count: number) {
  let zadosti = await startQueueApp(
    { decider: JANA, group: GROUP, kind },
    { environment: kind === 'enrolment' ? ROSTER : {} },
  )
  started.push(zadosti)
  let ids: string[] = []
  for (let index = 0; index < count; index += 1) ids.push(await seed(zadosti, kind, index))
  return { browser: await zadosti.signedIn(JANA), ids, zadosti }
}

async function seed({ database }: QueueApp, kind: Kind, index: number): Promise<string> {
  let id = newRowId()
  let at = FIRST_AT.add({ hours: index }).toString({ smallestUnit: 'millisecond' })
  await database.create(requests, {
    account_role: kind === 'account' ? 'member' : null,
    contact_email: `zadatel${index}@external.test`,
    created_at: at,
    first_name: 'Eva',
    id,
    kind,
    last_name: `Žadatelka ${index}`,
    verified_at: at,
  })
  if (kind === 'donation') {
    await database.create(donationDetails, {
      birth_date: '1990-05-14',
      city: 'České Budějovice',
      donor_type: 'person',
      id: newRowId(),
      postal_code: '37001',
      request_id: id,
      street: 'Květná 12',
      year: 2025,
    })
  }
  if (kind === 'enrolment') {
    await database.create(enrolmentDetails, { id: newRowId(), phone: '604123456', request_id: id })
  }
  if (kind === 'membership') {
    await database.create(membershipDetails, {
      address: 'Květná 12, 370 01 České Budějovice',
      application_code: String(index).padStart(8, '0'),
      birth_date: '1990-05-14',
      id: newRowId(),
      request_id: id,
    })
    await database.create(membershipScans, {
      id: newRowId(),
      request_id: id,
      size: 1,
      type: 'application/pdf',
    })
  }
  return id
}

type Row = { href: string; id: string; isFocused: boolean }

/** The rows, the page numbers and the counts of a page of a queue. */
async function readQueue(browser: TestBrowser, path: string) {
  let response = await browser.get(path)
  assert.equal(response.status, 200, path)
  let html = (await response.text()).replaceAll('&amp;', '&')
  let rows: Row[] = [...html.matchAll(/<a [^>]*href="(\/requests\/([a-z0-9]+)[^"]*)"[^>]*>/g)].map(
    ([tag, href, id]) => ({ href: href!, id: id!, isFocused: / autofocus/.test(tag) }),
  )
  let pagination = /<nav aria-label="Stránkování".*?<\/nav>/s.exec(html)?.[0] ?? null
  return {
    focused: rows.filter(({ isFocused }) => isFocused).map(({ id }) => id),
    html,
    ids: rows.map(({ id }) => id),
    page:
      pagination === null
        ? null
        : Number(/aria-current="page"[^>]*>.*?<\/span>(?:<!--.*?-->)*(\d+)/s.exec(pagination)?.[1]),
    pageHrefs: [...(pagination ?? '').matchAll(/href="([^"]+)"/g)].map(([, href]) => href!),
    rows,
  }
}

/** Where the link over a request's name leads. */
async function wayBackFrom(browser: TestBrowser, path: string): Promise<string> {
  let html = (await (await browser.get(path)).text()).replaceAll('&amp;', '&')
  let main = html.slice(html.indexOf('<main'))
  return /href="(\/requests\?[^"]+)"/.exec(main)?.[1] ?? ''
}

function queuePath(kind: Kind, rest = ''): string {
  return `/requests?kind=${kind}${rest}`
}

async function post(browser: TestBrowser, path: string, fields: Record<string, string> = {}) {
  let token = await browser.csrfToken(routes.admin.requests.index.href())
  let response = await browser.post(path, { _csrf: token, ...fields })
  assert.equal(response.status, 303, path)
  return response.headers.get('Location') ?? ''
}

describe('the pages of a queue', () => {
  for (let kind of KINDS) {
    it(`shows twenty at a time in the queue of the kind ${kind}, the button on each page`, async () => {
      let { browser, ids, zadosti } = await queueOf(kind, 20)
      let whole = await readQueue(browser, queuePath(kind))
      assert.deepEqual(whole.ids, ids)
      assert.equal(whole.page, null)

      ids.push(await seed(zadosti, kind, 20))
      let first = await readQueue(browser, queuePath(kind))
      let second = await readQueue(browser, queuePath(kind, '&page=2'))
      assert.deepEqual(first.ids, ids.slice(0, 20))
      assert.deepEqual(second.ids, ids.slice(20))
      assert.deepEqual([first.page, second.page], [1, 2])
      assert.ok(first.pageHrefs.includes(queuePath(kind, '&page=2')))
      assert.ok(second.pageHrefs.includes(queuePath(kind)))
      for (let { focused, html } of [first, second]) {
        assert.deepEqual(focused, [])
        assert.match(html, /Kopírovat odkaz na formulář/)
        assert.match(html, />21</)
      }
    })
  }

  it('opens the last page for one that is gone, and the first for what is no page', async () => {
    let { browser } = await queueOf('account', 21)
    assert.equal((await readQueue(browser, queuePath('account', '&page=9'))).page, 2)
    for (let value of ['0', '-1', 'x', '1.5', '']) {
      assert.equal((await readQueue(browser, queuePath('account', `&page=${value}`))).page, 1)
    }
  })

  it('pages the decided ones too, the newest first, and starts each filter on its first page', async () => {
    let { browser, ids, zadosti } = await queueOf('account', 42)
    for (let [index, id] of ids.entries()) {
      let at = FIRST_AT.add({ hours: 100 + index }).toString({ smallestUnit: 'millisecond' })
      let decision =
        index < 21 ? { done_at: at } : { decline_reason: 'Neznáme se.', declined_at: at }
      await zadosti.database.update(requests, id, decision)
    }
    let done = await readQueue(browser, queuePath('account', '&state=done&page=2'))
    assert.deepEqual(done.ids, [ids[0]])
    let declined = await readQueue(browser, queuePath('account', '&state=declined'))
    assert.deepEqual(declined.ids, ids.slice(22).reverse())
    /* The filter's own links name no page. */
    assert.ok(done.html.includes(`href="${queuePath('account', '&state=declined')}"`))
    assert.ok(done.html.includes(`href="${queuePath('account')}"`))
  })
})

describe('the way back from a request', () => {
  for (let kind of KINDS) {
    it(`keeps the page and the filter through every address of the kind ${kind}`, async () => {
      let { browser, ids } = await queueOf(kind, 25)
      let opened = (await readQueue(browser, queuePath(kind, '&page=2'))).rows[2]!
      assert.equal(opened.id, ids[22])
      assert.equal(opened.href, `/requests/${opened.id}?page=2&state=waiting`)

      /* The page, then every dialog a link or a form of it opens. */
      let paths = [opened.href]
      for (let path of paths) {
        let html = (await (await browser.get(path)).text()).replaceAll('&amp;', '&')
        let own = [...html.matchAll(/<(a|form) [^>]*(?:href|action)="([^"]*)"[^>]*>/g)]
          .map(([tag, name, href]) => ({ href: href!, isGet: /method="get"/.test(tag), name }))
          .filter(
            ({ href }) => href.startsWith(`/requests/${opened.id}`) && !href.endsWith('/scan'),
          )
        for (let { href, isGet, name } of own) {
          assert.ok(href.endsWith('?page=2&state=waiting'), `${path} → ${href}`)
          if (isGet) {
            /* A browser drops the query of a `GET` form's address, so its fields carry the view. */
            assert.match(html, /<input[^>]*name="page"[^>]*value="2"/)
            assert.match(html, /<input[^>]*name="state"[^>]*value="waiting"/)
          }
          if ((name === 'a' || isGet) && !paths.includes(href)) paths.push(href)
        }
      }
      assert.ok(paths.length > 1)

      let back = await wayBackFrom(browser, opened.href)
      assert.equal(back, queuePath(kind, `&page=2&from=${opened.id}`))
      let queue = await readQueue(browser, back)
      assert.deepEqual([queue.page, queue.focused], [2, [opened.id]])
    })
  }

  it('leads to the first page of the request’s own filter without a place in its address', async () => {
    let { browser, ids, zadosti } = await queueOf('account', 25)
    let id = ids[22]!
    assert.equal(await wayBackFrom(browser, `/requests/${id}`), queuePath('account'))
    assert.equal(await wayBackFrom(browser, `/requests/${id}?page=2&state=x`), queuePath('account'))
    await zadosti.database.update(requests, id, { done_at: '2026-12-20T08:00:00.000Z' })
    assert.equal(await wayBackFrom(browser, `/requests/${id}`), queuePath('account', '&state=done'))
  })

  it('leads to the request in its place once the account is made or the enrolment refused', async () => {
    let decisions = {
      account: (id: string) => routes.admin.requests.markDone.href({ id }),
      enrolment: (id: string) => routes.admin.enrolments.refuse.href({ id }),
    }
    for (let kind of ['account', 'enrolment'] as const) {
      let { browser, ids } = await queueOf(kind, 25)
      let decide = async (index: number) => {
        let view = '?page=2&state=waiting'
        let id = ids[index]!
        let page = await post(browser, `${decisions[kind](id)}${view}`, { reason: 'Neznáme se.' })
        assert.equal(page, `/requests/${id}${view}`)
        return readQueue(browser, await wayBackFrom(browser, page))
      }
      let next = await decide(22)
      assert.deepEqual([next.page, next.focused], [2, [ids[23]]], kind)
      /* The last one of all, so the one above it. */
      let above = await decide(24)
      assert.deepEqual([above.page, above.focused], [2, [ids[23]]], kind)
    }
  })

  it('survives a form that is refused', async () => {
    let actions = {
      donation: (id: string) => routes.admin.donations.end.href({ id }),
      enrolment: (id: string) => routes.admin.enrolments.refuse.href({ id }),
    }
    for (let kind of ['donation', 'enrolment'] as const) {
      let { browser, ids } = await queueOf(kind, 25)
      let view = '?page=2&state=waiting'
      let action = `${actions[kind](ids[22]!)}${view}`
      let _csrf = await browser.csrfToken(routes.admin.requests.index.href())
      let refused = await browser.post(action, { _csrf, reason: ' ' })
      assert.equal(refused.status, 422, kind)
      let html = (await refused.text()).replaceAll('&amp;', '&')
      assert.ok(html.includes(`action="${action}"`), kind)
      assert.ok(html.includes(`href="/requests/${ids[22]}${view}"`), kind)
    }
  })

  it('leads from the page of a request that is gone to the page it was opened from', async () => {
    let backs = { donation: '&page=2', enrolment: '&state=done&page=2' }
    for (let [kind, state] of [
      ['donation', 'waiting'],
      ['enrolment', 'done'],
    ] as const) {
      let { browser } = await queueOf(kind, 1)
      let gone = await browser.get(`/requests/${newRowId()}?page=2&state=${state}`)
      assert.equal(gone.status, 404)
      let html = (await gone.text()).replaceAll('&amp;', '&')
      assert.ok(html.includes(`href="${queuePath(kind, backs[kind])}"`), kind)
    }
  })

  it('names no page once the request that is gone may have been of another queue', async () => {
    let { zadosti } = await queueOf('donation', 1)
    await zadosti.database.create(kindGroups, {
      group_email: GROUP,
      id: newRowId(),
      kind: 'account',
    })
    let browser = await zadosti.signedIn(JANA)
    let gone = await browser.get(`/requests/${newRowId()}?page=2&state=done`)
    let html = (await gone.text()).replaceAll('&amp;', '&')
    assert.ok(html.includes(`href="${queuePath('donation')}"`))
  })

  it('leads to the request in its place once the donation or the application is deleted', async () => {
    let decisions = {
      donation: (id: string) => routes.admin.donations.markSent.href({ id }),
      membership: (id: string) => routes.admin.memberships.close.href({ id }),
    }
    for (let kind of ['donation', 'membership'] as const) {
      let { browser, ids } = await queueOf(kind, 21)
      let decide = async (index: number) => {
        let path = `${decisions[kind](ids[index]!)}?page=${index < 20 ? 1 : 2}&state=waiting`
        return readQueue(browser, await post(browser, path))
      }
      /* The only one of its page, whose page is gone with it. */
      let above = await decide(20)
      assert.deepEqual([above.page, above.focused], [null, [ids[19]]], kind)
      let next = await decide(5)
      assert.deepEqual(next.focused, [ids[6]], kind)

      /* Pressed again in another window: nothing says where it stood. */
      let again = await post(browser, `${decisions[kind](ids[5]!)}?page=1&state=waiting`)
      assert.equal(again, queuePath(kind))

      if (kind === 'membership') continue
      let end = `${routes.admin.donations.end.href({ id: ids[7]! })}?page=1&state=waiting`
      let ended = await readQueue(browser, await post(browser, end, { reason: 'Nenašli jsme ji.' }))
      assert.deepEqual(ended.focused, [ids[8]])
    }
  })

  it('takes nothing but a place of its own queue from the address', async () => {
    let { browser, ids, zadosti } = await queueOf('account', 25)
    let foreign = await seed(zadosti, 'donation', 22)
    for (let from of [foreign, newRowId(), 'x', '<script>']) {
      let path = queuePath('account', `&page=2&from=${encodeURIComponent(from)}`)
      let queue = await readQueue(browser, path)
      assert.deepEqual([queue.page, queue.focused], [2, []], from)
      assert.doesNotMatch(queue.html, /href="[^"]*from=/, from)
    }
    let moved = await readQueue(browser, queuePath('account', `&page=2&from=${ids[3]}`))
    assert.deepEqual([moved.page, moved.focused], [1, [ids[3]]])
    assert.equal((await (await zadosti.signedIn(MARIE)).get(queuePath('donation'))).status, 404)
  })
})
