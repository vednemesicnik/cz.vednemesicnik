import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { asyncContext } from 'remix/middleware/async-context'
import { createRouter } from 'remix/router'

import { Document } from '../document.tsx'
import {
  destructiveRowActionButton,
  ghostButton,
  primaryButton,
  rowActionButton,
  secondaryButton,
  smallGhostButton,
  smallPrimaryButton,
} from './button.ts'
import { renderPages } from '../../test-middleware.server.ts'

/**
 * That a button says where the keyboard is — and that it is the app's ring saying it.
 *
 * Rendered rather than read off the module, for the reason `theme.test.tsx` gives: what can
 * break is not a function. Every one of these styles declares its ring correctly on its own;
 * what decides whether a ring is drawn is what the other blocks of the tuple set.
 *
 * All blocks share one cascade layer, and two of the same weight rank by the order the page
 * emits them in — so a block that paints an outline of its own after the ring silences it.
 * That failure is invisible in the markup, in the module and in a screenshot of a page nobody
 * is tabbing through.
 */

/** The class of each emitted sheet, in the order the document declares them. */
function sheetsOf(page: string): string[] {
  return [...page.matchAll(/<style data-rmx-style="([^"]+)">/g)].map((match) => match[1])
}

/** One emitted sheet's body, by its class. */
function sheetOf(page: string, name: string): string {
  let sheet = new RegExp(`<style data-rmx-style="${name}">(.*?)</style>`, 's').exec(page)
  assert.ok(sheet, `no sheet was emitted for ${name}`)

  return sheet[1]
}

/**
 * The classes on the element whose text is `label`, in the order they apply — which is
 * the emitted order, not the order of the `class` attribute.
 */
function sheetsReaching(page: string, label: string): string[] {
  let element = new RegExp(`<[a-z]+[^>]* class="([^"]*)"[^>]*>${label}</[a-z]+>`).exec(page)
  assert.ok(element, `${label} is not on the page`)

  let classes = new Set(element[1].split(' '))

  return sheetsOf(page).filter((name) => classes.has(name))
}

/** The value a property ends up with: the last sheet reaching the element that declares it. */
function winning(page: string, label: string, property: string): string | null {
  let declaration = new RegExp(`(?:^|[;{\\s])${property}:\\s*([^;]+);`)
  let values = sheetsReaching(page, label)
    .map((name) => declaration.exec(sheetOf(page, name)))
    .filter((match) => match !== null)

  return values.length === 0 ? null : values[values.length - 1][1].trim()
}

const STYLES = [
  { label: 'primary', mix: primaryButton },
  { label: 'secondary', mix: secondaryButton },
  { label: 'ghost', mix: ghostButton },
  { label: 'rowAction', mix: rowActionButton },
  { label: 'smallGhost', mix: smallGhostButton },
  { label: 'smallPrimary', mix: smallPrimaryButton },
  { label: 'destructiveRowAction', mix: destructiveRowActionButton },
]

async function buttonsPage(): Promise<string> {
  let router = createRouter({ middleware: [renderPages(), asyncContext()] })

  router.get('/page', (context) =>
    context.render(
      <Document title="Tlačítka">
        {STYLES.map((style) => (
          <button key={style.label} mix={style.mix}>
            {style.label}
          </button>
        ))}
        <a href="/somewhere" mix={secondaryButton}>
          odkaz
        </a>
      </Document>,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/page'))
  assert.equal(response.status, 200)

  return await response.text()
}

/**
 * All `css()` blocks share one cascade layer, where a tone's `:hover` and `:active` would outrank
 * the plain colour of a block mixed in beside it: a red confirm would turn violet when pressed.
 * From the layer `defaults` a tone yields to every other block, whatever the selectors weigh.
 */
describe('the tone of a button', () => {
  it('stands in the layer under every other block, in every style', async () => {
    let page = await buttonsPage()

    for (let { label } of STYLES) {
      let toned = sheetsReaching(page, label)
        .map((name) => sheetOf(page, name))
        .filter((sheet) => /background:/.test(sheet))

      assert.equal(toned.length, 1, `${label} has no tone, or two`)
      assert.match(toned[0], /@layer defaults \{[^]*background:/)
      assert.doesNotMatch(toned[0].split('@layer defaults')[0], /background:/)
    }
  })
})

describe('the focus ring on a button', () => {
  it('is the last word on the outline, in every style', async () => {
    let page = await buttonsPage()

    for (let { label } of STYLES) {
      assert.equal(
        winning(page, label, 'outline'),
        '2px solid var(--color-focus)',
        `${label} does not end up with the app's ring`,
      )
      assert.equal(winning(page, label, 'outline-offset'), '2px')
    }
  })

  /*
   * An anchor styled as a button is the head's "Náhled", and it takes the same styles by the
   * same route.
   */
  it('reaches an anchor wearing the same style', async () => {
    assert.equal(winning(await buttonsPage(), 'odkaz', 'outline'), '2px solid var(--color-focus)')
  })
})
