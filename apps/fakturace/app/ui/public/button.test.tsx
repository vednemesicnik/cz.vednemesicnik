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
 * what decides whether a ring is drawn is which **cascade layer** the declaration lands in,
 * and that is settled by the page, not by the tuple.
 *
 * Each `css({})` becomes one layer, in the order the page emits it, and a later layer wins
 * whatever the specificity — so a tone that paints an outline silences a ring declared
 * before it. That failure is invisible in the
 * markup, in the module and in a screenshot of a page nobody is tabbing through.
 */

/** The layer name of each emitted sheet, in the order the document declares them. */
function layersOf(page: string): string[] {
  return [...page.matchAll(/<style data-rmx-style="([^"]+)">/g)].map((match) => match[1])
}

/** One emitted sheet's body, by layer name. */
function sheetOf(page: string, layer: string): string {
  let sheet = new RegExp(`<style data-rmx-style="${layer}">(.*?)</style>`, 's').exec(page)
  assert.ok(sheet, `no sheet was emitted for ${layer}`)

  return sheet[1]
}

/**
 * The classes on the element whose text is `label`, in the order the layers apply — which is
 * the emitted order, not the order of the `class` attribute.
 */
function layersReaching(page: string, label: string): string[] {
  let element = new RegExp(`<[a-z]+[^>]* class="([^"]*)"[^>]*>${label}</[a-z]+>`).exec(page)
  assert.ok(element, `${label} is not on the page`)

  let classes = new Set(element[1].split(' '))

  return layersOf(page).filter((layer) => classes.has(layer))
}

/** The value a property ends up with: the last layer reaching the element that declares it. */
function winning(page: string, label: string, property: string): string | null {
  let declaration = new RegExp(`(?:^|[;{\\s])${property}:\\s*([^;]+);`)
  let values = layersReaching(page, label)
    .map((layer) => declaration.exec(sheetOf(page, layer)))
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
