import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { session } from 'remix/middleware/session'
import { createCookie } from 'remix/cookie'
import { createRouter } from 'remix/router'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { describe, it } from 'remix/test'

import type { OrderMove } from '../public/order-marks.ts'
import { OrderingItems } from './component.tsx'

const ITEMS = ['Publikace', 'Slack', 'Manuál'].map((name, index) => ({
  action: `/links/${index}/move`,
  anchor: `link-${index}`,
  detail: index === 0 ? 'publikace.vednemesicnik.test' : undefined,
  id: String(index),
  name,
}))

/** The list as the page of a request, whose forms carry its token. */
async function drawn(move: OrderMove | null, items = ITEMS): Promise<string> {
  let router = createRouter({
    middleware: [
      session(createCookie('session', { secrets: ['test'] }), createMemorySessionStorage()),
      csrf(),
      asyncContext(),
    ],
  })
  let page = <OrderingItems id="links-order" items={items} label="Redakce" move={move} />
  router.map('*', async () => new Response(await renderToString(page)))
  let answer = await router.fetch(new Request('https://app.vednemesicnik.test/links'))
  return (await answer.text()).replaceAll(/<!--.*?-->/g, '')
}

function saidMove(html: string): string {
  return /<span role="status"[^>]*>([^<]*)</.exec(html)?.[1] ?? ''
}

describe('OrderingItems', () => {
  it('draws each item with its place, its detail and a form that sends the order seen', async () => {
    let html = await drawn(null)
    assert.equal(html.split('name="seen" type="hidden" value="0,1,2"').length, 4)
    assert.equal(html.split('name="to" type="hidden" value=""').length, 4)
    assert.match(html, /<li [^>]*id="link-1"/)
    assert.match(html, /publikace\.vednemesicnik\.test/)
    assert.equal(html.match(/aria-disabled="true"[^>]*aria-label="Výš: Publikace"/g)?.length, 1)
    assert.equal(html.match(/aria-disabled="true"[^>]*aria-label="Níž: Manuál"/g)?.length, 1)
    assert.equal(html.match(/aria-disabled="true"[^>]*aria-label/g)?.length, 2)
    assert.equal(saidMove(html), '')
    assert.doesNotMatch(html, /autofocus|data-changed=""/)
  })

  it('leaves focus on the pressed button of an item that moved and says its place', async () => {
    let html = await drawn({ by: 'up', id: '1', isDone: true })
    assert.match(saidMove(html), /^Přesunuto: Slack\. Pozice\s2, celkem\s3\.$/)
    assert.match(html, /<li data-changed=""[^>]*id="link-1"/)
    assert.equal(html.match(/autofocus/g)?.length, 1)
    assert.match(html, /<button[^>]*autofocus[^>]*aria-label="Výš: Slack"/)
  })

  it('leaves focus on the row of a dragged item, tinted only when it moved', async () => {
    assert.match(
      await drawn({ by: 'drag', id: '2', isDone: true }),
      /<li autofocus[^>]*data-changed=""[^>]*id="link-2"/,
    )
    let refused = await drawn({ by: 'drag', id: '2', isDone: false })
    assert.match(refused, /<li autofocus[^>]*id="link-2"/)
    assert.doesNotMatch(refused, /data-changed=""/)
    assert.equal(saidMove(refused), '')
  })

  it('says nothing of an item that is gone', async () => {
    let html = await drawn({ by: 'up', id: '9', isDone: false })
    assert.equal(saidMove(html), '')
    assert.doesNotMatch(html, /autofocus/)
  })
})
