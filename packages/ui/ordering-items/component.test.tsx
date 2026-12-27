import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import type { OrderMove } from '../public/order-marks.ts'
import { renderInRequest } from '../render-in-request.ts'
import { OrderingItems } from './component.tsx'

const ITEMS = ['Publikace', 'Slack', 'Manuál'].map((name, index) => ({
  action: `/links/${index}/move`,
  anchor: `link-${index}`,
  detail: index === 0 ? 'publikace.vednemesicnik.test' : undefined,
  id: String(index),
  name,
}))

/** The list as the page of a request, whose forms carry its token. */
async function drawn(
  move: OrderMove | null,
  { hasMoveToStart }: { hasMoveToStart?: boolean } = {},
): Promise<string> {
  let page = (
    <OrderingItems
      hasMoveToStart={hasMoveToStart}
      id="links-order"
      items={ITEMS}
      label="Redakce"
      move={move}
    />
  )
  return (await renderInRequest(page)).replaceAll(/<!--.*?-->/g, '')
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

  it('has the button to the start only where the list asks for it', async () => {
    assert.doesNotMatch(await drawn(null), /Na začátek|value="top"/)
    let html = await drawn({ by: 'top', id: '0', isDone: true }, { hasMoveToStart: true })
    assert.equal(html.match(/<button[^>]*value="top"/g)?.length, 3)
    assert.match(html, /<button[^>]*autofocus[^>]*aria-label="Na začátek: Publikace"/)
    assert.equal(html.match(/aria-disabled="true"[^>]*aria-label="Na začátek/g)?.length, 1)
  })

  it('says nothing of an item that is gone', async () => {
    let html = await drawn({ by: 'up', id: '9', isDone: false })
    assert.equal(saidMove(html), '')
    assert.doesNotMatch(html, /autofocus/)
  })
})
