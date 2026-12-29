import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import type { RemixNode } from 'remix/component'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { session } from 'remix/middleware/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import { createSeedState } from '../data/fixtures.server.ts'
import { today } from '../domain/dates.ts'
import { Document } from './document.tsx'
import { InternalNotePanel } from './internal-note.tsx'
import { invoiceActions } from './invoice-actions.ts'
import { DropdownActions, MenuDismiss, RowActions } from './row-actions.tsx'
import { renderPages } from '../test-middleware.server.ts'

/**
 * That an open menu tints its trigger — and that the tint is the last word on the matter.
 *
 * The rule itself is one line; what can break is where it lands. Each `css({})` becomes its
 * own cascade layer in the order the page first uses it, the neutral tone paints `background`
 * flat, and a later layer beats an earlier one whatever the specificity. Written on the
 * `<details>`, the rule therefore wins or loses depending on **what else is on the page**:
 * every screen this app has happens to use a secondary button before it reaches a menu, so
 * the loss would have shown up on whichever screen was built next and nowhere before it.
 *
 * The page below is that screen, on purpose: a menu and nothing else, so the trigger is the
 * first thing on it to reach for the tone. `openTriggerStyle` survives it by living on the
 * `<summary>` and being mixed after the button, which is the only ordering the element
 * controls itself.
 */

const GROUPS = [
  [
    { href: '/doklad', label: 'Otevřít doklad' },
    { href: '/pdf', label: 'Stáhnout PDF' },
  ],
]

const THREE_GROUPS = [
  ...GROUPS,
  [{ href: '/znovu', label: 'Odeslat znovu' }],
  [{ danger: true, href: '/storno', label: 'Stornovat' }],
]

/** The layer names in the order the document declares them. */
function layersOf(page: string): string[] {
  return [...page.matchAll(/<style data-rmx-style="([^"]+)">/g)].map((match) => match[1]!)
}

function sheetOf(page: string, layer: string): string {
  let sheet = new RegExp(`<style data-rmx-style="${layer}">(.*?)</style>`, 's').exec(page)
  assert.ok(sheet, `no sheet was emitted for ${layer}`)

  return sheet[1]!
}

/** The layers reaching the one `<summary>`, in the order they apply. */
function layersReachingTrigger(page: string): string[] {
  let element = /<summary[^>]* class="([^"]*)"/.exec(page)
  assert.ok(element, 'the menu rendered without a trigger')

  let classes = new Set(element[1]!.split(' '))

  return layersOf(page).filter((layer) => classes.has(layer))
}

async function lonelyMenuPage(): Promise<string> {
  let router = createRouter({ middleware: [renderPages(), asyncContext()] })

  router.get('/page', (context) =>
    context.render(
      <Document title="Spouštěč">
        <DropdownActions groups={GROUPS} />
      </Document>,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/page'))
  assert.equal(response.status, 200)

  return await response.text()
}

describe('the trigger of an open menu', () => {
  it('has the last word on its own background, even with nothing else on the page', async () => {
    let page = await lonelyMenuPage()

    let painted = layersReachingTrigger(page)
      .map((layer) => /(?:^|[;{\s])background:\s*([^;]+);/.exec(sheetOf(page, layer)))
      .filter((match) => match !== null)

    assert.ok(painted.length > 0, 'nothing paints the trigger at all')
    assert.equal(
      painted[painted.length - 1]![1]!.trim(),
      'var(--color-control-open)',
      'the tone paints over the open state — the rule is in an earlier layer than the button',
    )
  })

  /*
   * The selector, separately from the property. `css({})` only substitutes a **leading** `&`:
   * written as `details[open] > &`, the whole entry is emitted as an unusable declaration
   * whose name is the selector — which the assertion above cannot tell from a missing rule.
   */
  it('paints it only while the menu stands open', async () => {
    let page = await lonelyMenuPage()

    let sheet = layersReachingTrigger(page)
      .map((layer) => sheetOf(page, layer))
      .find((body) => body.includes('--color-control-open'))

    assert.ok(sheet, 'no layer carries the open state')
    assert.match(sheet, /&:is\(details\[open\] > \*\)\s*\{/)
  })
})

/**
 * The three gestures a `<details>` does not have, and the one line in the app that speaks.
 *
 * None of this is observable in `node --test`: there is no browser here, so what these pin is
 * the contract between the markup and the script — the attribute the script looks for, the
 * once-per-document rule that makes one listener enough, and the fact that the menu's rule is
 * the exception to `aria-hidden`. The gestures themselves are checked by hand in Chrome,
 * Safari and Firefox.
 */
describe('the way out of an open menu', () => {
  async function pageWith(node: RemixNode): Promise<string> {
    let router = createRouter({ middleware: [renderPages(), asyncContext()] })
    router.get('/page', (context) => context.render(<Document title="Menu">{node}</Document>))

    let response = await router.fetch(new Request('http://localhost/page'))
    assert.equal(response.status, 200)

    return await response.text()
  }

  it('marks both surfaces with the attribute the script looks for', async () => {
    let row = await pageWith(
      <RowActions actions={{ internalNote: false, menu: GROUPS, primary: null }} />,
    )
    let head = await pageWith(<DropdownActions groups={GROUPS} />)

    for (let [page, surface] of [
      [row, 'the row'],
      [head, 'the page head'],
    ] as const) {
      let menus = [...page.matchAll(/<details[^>]*>/g)].map(([tag]) => tag)

      assert.equal(menus.length, 1, `${surface} drew no menu to mark`)
      assert.ok(menus[0]!.includes('data-menu'), `${surface}'s menu is invisible to the script`)
    }
  })

  /* One listener on `document` serves every menu, and the table draws one per row — so the
     script belongs to the layout and a second copy would bind the same three listeners twice. */
  it('is not carried by the menus themselves', async () => {
    let page = await pageWith(
      <>
        <RowActions actions={{ internalNote: false, menu: GROUPS, primary: null }} />
        <DropdownActions groups={GROUPS} />
      </>,
    )

    assert.equal([...page.matchAll(/data-menu/g)].length, 2, 'both menus should be marked')
    assert.equal(
      [...page.matchAll(/addEventListener\("click"/g)].length,
      0,
      'a menu that ships the script ships it once per row',
    )
  })

  it('binds each gesture exactly once where it is rendered', async () => {
    let page = await pageWith(<MenuDismiss />)

    for (let gesture of ['click', 'focusin', 'keydown', 'toggle']) {
      assert.equal(
        [...page.matchAll(new RegExp(`addEventListener\\("${gesture}"`, 'g'))].length,
        1,
        `${gesture} is bound a number of times that is not one`,
      )
    }
    assert.match(page, /\[data-menu\]\[open\]/, 'the script closes something other than a menu')
  })

  /*
   * `Navigace a hlášky → Oddělovač`: the rule is announced only where it alone carries the grouping.
   * Here the groups have no headings, so it does — and this is the only place in the app where
   * a `<hr>` reaches the accessibility tree.
   */
  it('lets the rule between groups be the one that speaks', async () => {
    let page = await pageWith(<DropdownActions groups={THREE_GROUPS} />)
    let rules = [...page.matchAll(/<hr[^>]*>/g)].map(([rule]) => rule)

    assert.equal(rules.length, 2, 'three groups are divided twice, not three times')
    assert.ok(
      rules.every((rule) => !rule.includes('aria-hidden')),
      'the only line in the app that carries a grouping was hidden from the reader of it',
    )
  })
})

/**
 * The one name three elements have to agree on.
 *
 * `Navigace a hlášky → Popover` puts the panel's anchor on the row's own "⋯" and not on the item that
 * opened it, because the menu closes as the panel opens and an invoker inside a closed
 * `<details>` is not rendered — measured in Chrome, the panel goes from under its trigger to
 * `x=0 y=6` the moment the menu shuts. The `<summary>` therefore declares the anchor, the panel
 * points at it, and `data-anchor` carries the same relationship for the script that hands focus
 * back. Nothing in a type connects the three; this does.
 */
describe('what the note panel hangs from', () => {
  async function rowWithNote(): Promise<string> {
    let invoice = createSeedState().invoices.find((candidate) => candidate.number !== null)
    assert.ok(invoice)
    let actions = invoiceActions(invoice, today())
    assert.ok(actions.internalNote, 'the fixture keeps no note, so there is no panel to place')

    /* The panel carries a form, and a form carries `CsrfField`, which reads the session. */
    let router = createRouter({
      middleware: [
        renderPages(),
        session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
        asyncContext(),
        csrf(),
      ],
    })
    router.get('/page', (context) =>
      context.render(
        <Document title="Kotva">
          <RowActions actions={actions} />
          <InternalNotePanel invoice={invoice} />
        </Document>,
      ),
    )

    let response = await router.fetch(new Request('http://localhost/page'))
    assert.equal(response.status, 200)

    return await response.text()
  }

  it('names the trigger as the anchor the panel points at', async () => {
    let page = await rowWithNote()
    let declared = /<summary[^>]*style="[^"]*anchor-name:\s*([^;"]+)/.exec(page)
    let pointed = /<div[^>]*popover[^>]*style="[^"]*position-anchor:\s*([^;"]+)/.exec(page)

    assert.ok(declared, 'the trigger declares no anchor')
    assert.ok(pointed, 'the panel points at no anchor')
    assert.equal(declared[1]!.trim(), pointed[1]!.trim())
  })

  it('points the focus hand-back at the panel it belongs to', async () => {
    let page = await rowWithNote()
    let named = /<summary[^>]*data-anchor="([^"]+)"/.exec(page)
    let panel = /<div id="([^"]+)"[^>]*popover=/.exec(page)

    assert.ok(named, 'the trigger carries no data-anchor for the script to find it by')
    assert.ok(panel, 'no panel was drawn')
    assert.equal(named[1], panel[1], 'the script would hand focus back to the wrong row')
  })
})

/**
 * What a menu asks the client runtime for, and why only the caller can say it.
 *
 * The runtime writes the history entry from the URL a form **posts to**, and every act here
 * posts to `/invoices/issued/:id/<act>` — an address no screen is rendered at. So it reads
 * each submission as a move elsewhere: an entry is pushed, and the `303` replaces it with
 * wherever the act answered. On the doklad that answer is the page the menu stands on, which
 * leaves it in the history twice; on a table it is a different screen and the push is right.
 * Nothing in the markup distinguishes the two, which is what `keepsEntry` is.
 */
describe('what a menu asks of the navigation', () => {
  const ACT = [[{ label: 'Označit jako uhrazenou', post: '/invoices/issued/x/mark-paid' }]]

  async function menuPage(node: RemixNode): Promise<string> {
    /* A posting item carries `CsrfField`, which reads the session. */
    let router = createRouter({
      middleware: [
        renderPages(),
        session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
        asyncContext(),
        csrf(),
      ],
    })
    router.get('/page', (context) => context.render(<Document title="Akce">{node}</Document>))

    let response = await router.fetch(new Request('http://localhost/page'))
    assert.equal(response.status, 200)

    return await response.text()
  }

  function actFormOf(page: string): string {
    let form = /<form[^>]*action="[^"]*mark-paid"[^>]*>/.exec(page)
    assert.ok(form, 'the menu drew no posting item')

    return form[0]
  }

  it('replaces the entry where the act lands again', async () => {
    let form = actFormOf(await menuPage(<DropdownActions groups={ACT} keepsEntry />))

    assert.match(form, /data-rmx-history="replace"/)
  })

  /* The screen repaints around the reader, so it is not a screen they arrived at. */
  it('keeps the reader where they were where the act lands again', async () => {
    let form = actFormOf(await menuPage(<DropdownActions groups={ACT} keepsEntry />))

    assert.match(form, /data-rmx-reset-scroll="false"/)
  })

  it('asks for nothing on a row, where the act opens the doklad', async () => {
    let form = actFormOf(
      await menuPage(<RowActions actions={{ internalNote: false, menu: ACT, primary: null }} />),
    )

    assert.ok(!form.includes('data-rmx-history'), 'a real navigation was told to replace its entry')
    assert.ok(
      !form.includes('data-rmx-reset-scroll'),
      'a new screen was told to open where the last one was left',
    )
  })

  /* A form posting to the address it was rendered at already
     replaces, and restoring the push would put Back back on the URL it started from. */
  it('never reaches for push', async () => {
    let page = await menuPage(<DropdownActions groups={ACT} keepsEntry />)

    assert.ok(!page.includes('data-rmx-history="push"'))
  })
})
