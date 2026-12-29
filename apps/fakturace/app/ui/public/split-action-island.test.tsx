import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { session } from 'remix/middleware/session'
import { createRouter } from 'remix/router'
import { createMemorySessionStorage } from 'remix/session-storage/memory'

import { CsrfField } from '../csrf-field.tsx'
import { Document } from '../document.tsx'
import { ISSUE_VARIANTS_LABEL, issueVariantRows, REMEMBER_ROW } from '../invoice-actions.ts'
import { SplitAction } from './split-action-island.tsx'
import { renderPages } from '../../test-middleware.server.ts'

/**
 * The markup `5d` asks for, which is the half a typecheck cannot see.
 *
 * One thing carries the whole component and it is the thing that was wrong the first time this
 * shipped: **the panel chooses, it does not act.** Every row is a radio, the act is one submit
 * button, and pressing that button is the only way anything happens — *„Volba se nikam
 * neukládá, pokud se nezaškrtne poslední řádek."*
 *
 * Radios rather than state in the island, so that holds with no script at all: the chosen
 * variant is a field of the act's own form either way, and hydration only moves the words on
 * the button.
 */

const ROWS = issueVariantRows('send')

function aRouter() {
  return createRouter({
    middleware: [
      renderPages(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
    ],
  })
}

/* The doklad's and the preview's shape: a form of its own, token and all. */
async function pageWith(rows = ROWS, remember = false): Promise<string> {
  let router = aRouter()

  router.get('/page', (context) =>
    context.render(
      <Document title="Vystavit">
        <form action="/issue" method="post">
          <CsrfField />
          <SplitAction
            field="landing"
            menuLabel={ISSUE_VARIANTS_LABEL}
            remember={remember ? REMEMBER_ROW : undefined}
            variants={rows}
          />
        </form>
      </Document>,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/page'))
  assert.equal(response.status, 200)

  return await response.text()
}

/** Every `<input>` in document order, as `name=value` plus whether it is checked. */
function inputsOf(page: string): string[] {
  return [...page.matchAll(/<input[^>]*>/g)]
    .map((match) => match[0]!)
    .filter((tag) => !tag.includes('type="hidden"'))
    .map((tag) => {
      let name = /name="([^"]*)"/.exec(tag)?.[1] ?? ''
      let value = /value="([^"]*)"/.exec(tag)?.[1] ?? ''
      return `${name}=${value}${tag.includes('checked') ? ' ✓' : ''}`
    })
}

describe('the split button as markup', () => {
  it('offers the four acts as one field of radios, the chosen one checked', async () => {
    assert.deepEqual(await inputsOf(await pageWith()), [
      'landing=send ✓',
      'landing=print',
      'landing=pdf',
      'landing=plain',
    ])
  })

  /* The point of the whole rebuild: nothing in the panel submits. */
  it('leaves every act to the one button', async () => {
    let page = await pageWith()
    let submits = [...page.matchAll(/<button[^>]*>/g)].filter((match) =>
      match[0]!.includes('submit'),
    )

    assert.equal(submits.length, 1, 'the panel carries a control that acts on its own')
    assert.ok(!submits[0]![0]!.includes('name="landing"'), 'the act carries the choice itself')
  })

  it('says on the button what the checked row says', async () => {
    let page = await pageWith(issueVariantRows('print'))
    let act = /<button[^>]*type="submit"[^>]*>(.*?)<\/button>/s.exec(page)

    assert.ok(act, 'the act came out without a button')
    assert.match(act[1]!, /Vystavit a vytisknout/)
  })

  /* `5d` draws the chosen row first, and the island starts on the row it is handed first. */
  it('puts the chosen row at the top', async () => {
    let page = await pageWith(issueVariantRows('pdf'))

    assert.equal(inputsOf(page)[0], 'landing=pdf ✓')
  })

  it('gives the arrow half a name of its own', async () => {
    let summary = /<summary[^>]*>/.exec(await pageWith())

    assert.ok(summary, 'the act came out without an arrow')
    assert.ok(summary[0].includes(`aria-label="${ISSUE_VARIANTS_LABEL}"`))
  })

  it('writes the resulting state beside the one act that needs it', async () => {
    assert.ok((await pageWith()).includes('— zůstane K odeslání'))
  })

  it('reaches a form by id when the caller did not wrap it in one', async () => {
    let router = aRouter()

    router.get('/page', (context) =>
      context.render(
        <Document title="Vystavit">
          <SplitAction
            field="landing"
            form="invoice-form"
            intent={{ name: 'intent', value: 'issue' }}
            menuLabel="Další"
            variants={ROWS}
          />
        </Document>,
      ),
    )

    let page = await (await router.fetch(new Request('http://localhost/page'))).text()

    assert.equal(
      [...page.matchAll(/form="invoice-form"/g)].length,
      5,
      'the act or one of its choices cannot reach the page form',
    )
    assert.ok(page.includes('name="intent"'), 'the act does not say which intent it is')
  })

  /* `5d` puts it last, under a rule, and only where it has something to write. */
  it('draws the remember row only when it is asked for', async () => {
    assert.ok(!(await pageWith()).includes(REMEMBER_ROW.label))

    let withRow = await pageWith(ROWS, true)
    assert.ok(withRow.includes(REMEMBER_ROW.label))
    assert.ok(withRow.includes(`name="${REMEMBER_ROW.name}"`))
  })

  /*
   * `Řádek tabulky → Rozdělené tlačítko`: the open arrow goes a step darker on the accent, and
   * explicitly **not** to `--color-control-open` — that token is a step away from a white
   * secondary, so on an accent fill it would be a step towards the surface rather than from it.
   */
  it('opens a step darker on the accent, never on the menu trigger’s token', async () => {
    let page = await pageWith()
    let summary = /<summary[^>]* class="([^"]*)"/.exec(page)
    assert.ok(summary, 'the act came out without an arrow')

    let sheets = [...page.matchAll(/<style data-rmx-style="([^"]+)">(.*?)<\/style>/gs)]
    let classes = new Set(summary[1]!.split(' '))
    let painted = sheets
      .filter((sheet) => classes.has(sheet[1]!))
      .map((sheet) => /details\[open\][^{]*\{[^}]*background:\s*([^;]+);/.exec(sheet[2]!))
      .filter((match) => match !== null)

    assert.equal(painted.length, 1, 'nothing paints the open arrow, or two things do')
    assert.equal(painted[0]![1]!.trim(), 'var(--color-accent-700)')
  })
})
