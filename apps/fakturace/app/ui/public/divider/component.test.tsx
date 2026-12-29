import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { asyncContext } from 'remix/middleware/async-context'
import { createRouter } from 'remix/router'

import { Document } from '../../document.tsx'
import { Divider } from './component.tsx'
import { renderPages } from '../../../test-middleware.server.ts'

/**
 * That `tight` is `5` and not `11`.
 *
 * The measure is one declaration; what can break is where it lands. `css({})` gives every
 * block a cascade layer of its own, declared in the order the page first uses it, and a later
 * layer beats an earlier one whatever the specificity says — so `tight` overriding the base
 * margin is not a fact about the two rules, it is a fact about which of the two the document
 * emitted first. Mixed on one element the order is the array's, and this pins that: read
 * backwards, the menu's groups would sit `11` apart while every drawing says `5`, and nothing
 * in a type or a render would say so.
 */

async function pageWith(spacing: 'row' | 'tight' | undefined): Promise<string> {
  let router = createRouter({ middleware: [renderPages(), asyncContext()] })
  router.get('/page', (context) =>
    context.render(
      <Document title="Oddělovač">
        <Divider spacing={spacing} />
      </Document>,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/page'))
  assert.equal(response.status, 200)

  return await response.text()
}

/** The measure the browser would land on: the last `margin` any layer reaching the rule sets. */
function marginOn(page: string): string {
  let rule = /<hr[^>]*>/.exec(page)
  assert.ok(rule, 'the divider drew no rule at all')

  let classes = new Set(/class="([^"]*)"/.exec(rule[0])?.[1]?.split(' ') ?? [])
  let declared = [...page.matchAll(/<style data-rmx-style="([^"]+)">(.*?)<\/style>/gs)]
  let margins = declared
    .filter(([, layer]) => classes.has(layer!))
    .map(([, , sheet]) => /(?:^|[;{\s])margin:\s*([^;]+);/.exec(sheet!)?.[1]?.trim())
    .filter((margin) => margin !== undefined)

  assert.ok(margins.length > 0, 'nothing measures the rule')

  return margins[margins.length - 1]!
}

describe('the measure a divider carries', () => {
  it('spaces siblings in a card by the row measure', async () => {
    assert.equal(marginOn(await pageWith('row')), '11px 0')
  })

  /* `row` is what a caller gets for saying nothing, because it is the measure that applies
     wherever the line is not inside a layer — which is everywhere but the menus. */
  it('is the row measure when the caller names none', async () => {
    assert.equal(marginOn(await pageWith(undefined)), '11px 0')
  })

  it('closes to the tight measure inside a layer, in a layer that wins', async () => {
    assert.equal(marginOn(await pageWith('tight')), '5px 0')
  })

  /*
   * `Navigace a hlášky → Oddělovač`: decoration everywhere the words carry the grouping, announced
   * only between groups of actions in a layer — which is what `tight` means, so the two travel
   * together and need no second prop.
   */
  it('hides itself from a screen reader unless it is the one carrying the grouping', async () => {
    assert.match(/<hr[^>]*>/.exec(await pageWith('row'))![0], /aria-hidden="true"/)
    assert.doesNotMatch(/<hr[^>]*>/.exec(await pageWith('tight'))![0], /aria-hidden/)
  })
})
