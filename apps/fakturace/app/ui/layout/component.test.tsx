import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import type { RemixNode } from 'remix/component'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import { Layout } from './component.tsx'
import { renderPages } from '../../test-middleware.server.ts'

/**
 * The two things the shell draws that no page does: the way out of the app, and the card any
 * of its acts opens.
 *
 * Rendered rather than unit-tested because what can break is not a function. The panel's link
 * has to be the question's own address, and the card's `<dialog>` has to stand **outside** the
 * subtree the shell switches off — a card inside it is switched off along with the page, which
 * every "is there an `inert`" assertion would still pass.
 *
 * The stack below is the app's own, minus the parts a URL has nothing to do with;
 * `asyncContext()` is the load-bearing one, since it is what lets the shell read the
 * request at all. Deliberately no `takeToasts()`: an unset context key reads as
 * `undefined`, so `ToastStack` renders nothing and this stays about the shell.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

function testRouter(editor: typeof EDITOR | undefined, dialog?: RemixNode) {
  let router = createRouter({
    middleware: [
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
    ],
  })

  router.get('/invoices/issued', (context) =>
    context.render(
      <Layout
        breadcrumbs={[{ href: '/invoices', label: 'Faktury' }, { label: 'Vydané' }]}
        dialog={dialog}
        editor={editor}
        section="invoices"
        title="Faktury"
      />,
    ),
  )

  /* The other shape of screen: one whose tabs draw the raisable banner themselves, so the shell
     must not draw a second. `CustomerLayout` is the only caller, and its own suite checks where
     it puts it — what belongs here is that the shell steps aside. */
  router.get('/customers/c1', (context) =>
    context.render(<Layout editor={editor} hasTabs section="customers" title="Odběratel" />),
  )

  /* A screen with neither a trail nor a head — no caller draws one today, but the slot is
     optional and an empty banner is what a careless condition would leave behind. */
  router.get('/bare', (context) => context.render(<Layout editor={editor} section="invoices" />))

  return router
}

async function shellAt(url: string, editor: typeof EDITOR | undefined, dialog?: RemixNode) {
  let response = await testRouter(editor, dialog).fetch(new Request(`http://localhost${url}`))

  assert.equal(response.status, 200)
  return await response.text()
}

/** Signed in, which is every page that renders the panel. */
function panelAt(url: string) {
  return shellAt(url, EDITOR)
}

describe('the sign-out link in the panel', () => {
  /* `10a`, since 2 Sep 2026: the question has its own path and the card adds nothing to the
     address. So the link is the same on every screen, and the filter of the list it was
     clicked on never leaves the address bar — nothing navigates. */
  it('leads to the question at its own address, whatever screen it is clicked on', async () => {
    let html = await panelAt('/invoices/issued?year=2026&status=overdue&q=abc')

    assert.match(html, /<a[^>]*data-ask[^>]*href="\/sign-out"/)
    assert.doesNotMatch(html, /action=sign-out/)
  })

  it('is absent when nobody is signed in', async () => {
    // `problem-page.tsx` renders the shell with no editor. Nothing to sign out of.
    let html = await shellAt('/invoices/issued', undefined)

    assert.doesNotMatch(html, /Odhlásit se/)
  })
})

describe('the card the shell carries', () => {
  it('is on the page for a signed-in reader, and empty until something is asked', async () => {
    let html = await panelAt('/invoices/issued?year=2026')

    assert.match(html, /<dialog/)
    assert.doesNotMatch(html, /Odhlásit se z fakturace\?/)
  })

  it('is not there for a reader who is not signed in', async () => {
    let html = await shellAt('/invoices/issued', undefined)

    assert.doesNotMatch(html, /<dialog/)
  })
})

/**
 * Where the inert subtree ends, found by counting the `<div>`s it opens and closes.
 *
 * Containment is what these tests are about, and a regex cannot see it: a dialog sitting
 * inside the shell matches every "is there an `inert`" assertion while being switched off
 * along with the page. Counted rather than parsed because the shell's own markup is all
 * `<div>`, and none of it self-closes.
 */
function endOfInertShell(html: string): number {
  let start = html.indexOf('<div inert')
  assert.notEqual(start, -1, 'the shell carries no inert attribute')

  let tags = /<div\b|<\/div>/g
  tags.lastIndex = start

  let depth = 0
  let tag = tags.exec(html)
  while (tag !== null) {
    depth += tag[0] === '</div>' ? -1 : 1
    if (depth === 0) return tags.lastIndex
    tag = tags.exec(html)
  }

  throw new Error('the inert shell never closes')
}

/*
 * `aria-modal="true"` is a promise that everything outside the dialog is unavailable, and it
 * only ever reached assistive tech: the tab order is the browser's, and no ARIA attribute
 * touches it. `inert` is what makes the promise true without script — for the one dialog that
 * still comes through the slot, the invoice picker of `1g`. A confirmation needs none of it,
 * because `showModal()` makes the document inert from the specification.
 */
describe('the page under a dialog the page supplied', () => {
  it('stays reachable when the slot is empty', async () => {
    let html = await panelAt('/invoices/issued?year=2026')

    assert.doesNotMatch(html, /\sinert[\s>=]/)
  })

  it('is switched off, and the dialog stands outside what it switches off', async () => {
    let html = await shellAt('/invoices/issued', EDITOR, <div role="dialog">Ze které faktury?</div>)

    assert.match(html, /<div inert[\s>]/)
    assert.ok(
      html.indexOf('role="dialog"') > endOfInertShell(html),
      'the dialog is inside the subtree that has just been made unreachable',
    )
  })
})

/*
 * The shell carries the menus' way out, and carries it once. Once per document is the whole
 * reason it is here rather than on `RowActions` — the invoice table draws one of those per
 * row, and each copy would bind the same listeners again.
 */
describe('the dismiss behaviour the menus rely on', () => {
  it('reaches every page of the app, bound exactly once', async () => {
    let page = await panelAt('/invoices/issued')
    /* The script itself, not "a script": `toast.tsx` binds listeners from its own inline one,
       and counting them across the document would tie this to whether a toast happens to be
       on the page. */
    let scripts = [...page.matchAll(/<script>(.*?)<\/script>/gs)]
      .map(([, body]) => body!)
      .filter((body) => body.includes('[data-menu][open]'))

    assert.equal(scripts.length, 1, 'the dismiss script is on the page a number of times not one')

    for (let gesture of ['click', 'focusin', 'keydown', 'toggle']) {
      assert.equal(
        [...scripts[0]!.matchAll(new RegExp(`addEventListener\\("${gesture}"`, 'g'))].length,
        1,
        `${gesture} is bound a number of times that is not one`,
      )
    }
  })
})

/*
 * `04 Navigace a hlášky`, spec *Drobečky a hlavička stránky*: the trail and the head are one block,
 * and that block is the page's banner. The preview screen skips `Layout` and draws its own
 * (`../../actions/invoices/invoice-preview.test.tsx`), so this is the same check for the sixteen
 * screens that do use it — what the two must not do is disagree about what the banner contains.
 */
describe('the landmarks the shell draws', () => {
  it('heads the page with a banner and puts the trail inside it', async () => {
    let html = await panelAt('/invoices/issued')

    assert.equal([...html.matchAll(/<header[\s>]/g)].length, 1)
    assert.match(html, /<main[\s>]/)

    let trail = html.indexOf('aria-label="Cesta ke stránce"')

    assert.ok(trail > html.indexOf('<header'), 'the trail stands above the banner')
    assert.ok(trail < html.indexOf('</header>'), 'the trail stands below the banner')
  })

  it('draws no banner on a screen that has neither trail nor head', async () => {
    let html = await panelAt('/bare')

    assert.doesNotMatch(html, /<header[\s>]/)
  })
})

/*
 * `9g` puts the banner *„na té obrazovce, ne prázdná karta a ne celá stránka"*, and the browser
 * module that raises one finds it by a single attribute. Two of them on a page and the message
 * lands in whichever the query happens to reach first; none and the failure is silent again.
 */
describe('the banner a browser module can raise', () => {
  it('is on every screen the shell draws, exactly once', async () => {
    let html = await panelAt('/invoices/issued?year=2026')

    assert.equal([...html.matchAll(/data-screen-banner/g)].length, 1)
  })

  it('stands under the head and above the content', async () => {
    let html = await panelAt('/invoices/issued')

    assert.ok(
      html.indexOf('data-screen-banner') > html.indexOf('<h1'),
      'the banner is drawn above the page head',
    )
    assert.ok(
      html.indexOf('data-screen-banner') < html.indexOf('<main'),
      'the banner is drawn inside the content rather than above it',
    )
  })

  it('is left to a screen with tabs, which draws it under them', async () => {
    let html = await shellAt('/customers/c1', EDITOR)

    assert.doesNotMatch(html, /data-screen-banner/)
  })
})
