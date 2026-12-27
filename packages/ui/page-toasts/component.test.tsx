import * as assert from 'remix/assert'
import type { RemixNode } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { asyncContext } from 'remix/middleware/async-context'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import { PageToasts } from './component.tsx'

/** `node` as the page of a request to `path`, which the toasts read the page's address from. */
async function drawn(node: RemixNode, path = '/requests?state=waiting'): Promise<string> {
  let router = createRouter({ middleware: [asyncContext()] })
  router.map('*', async () => new Response(await renderToString(node)))
  let answer = await router.fetch(new Request(`https://app.vednemesicnik.test${path}`))
  return answer.text()
}

/** What the page tells the toast of a failed page change, `null` where the page draws none. */
function failureProps(html: string): unknown {
  let data = /<script type="application\/json" id="rmx-data">(.*?)<\/script>/s.exec(html)?.[1]
  let islands = Object.values(JSON.parse(data ?? '{}').h ?? {}) as {
    exportName: string
    props: unknown
  }[]
  return islands.find((island) => island.exportName === 'PageChangeFailure')?.props ?? null
}

const PAIR = ':has([data-page-change-failure]) { scroll-padding-bottom:'

describe('PageToasts', () => {
  it('keeps both live regions in the page with no toast', async () => {
    let html = await drawn(<PageToasts tallest={83} />)
    assert.match(html, /data-toast-slot/)
    assert.match(html, /role="alert"/)
    assert.match(html, /role="status"/)
    assert.doesNotMatch(html, /data-toast=/)
  })

  it('draws an error with its close button and its detail', async () => {
    let html = await drawn(
      <PageToasts
        tallest={83}
        toast={{ detail: 'Pozvánka odešla 3 lidem.', message: 'Neuloženo.', tone: 'error' }}
      />,
    )
    assert.match(html, /data-tone="error"/)
    assert.match(html, /Neuloženo\./)
    assert.match(html, /Pozvánka odešla 3 lidem\./)
    assert.match(html, /<button [^>]*data-toast-close=""/)
    assert.doesNotMatch(html, /<div data-leaving=""/)
  })

  it('lets a neutral toast leave by itself, without a close button', async () => {
    let html = await drawn(
      <PageToasts tallest={83} toast={{ message: 'Uloženo.', tone: 'neutral' }} />,
    )
    assert.match(html, /data-tone="neutral"/)
    assert.match(html, /<div data-leaving=""/)
    assert.doesNotMatch(html, /<button [^>]*data-toast-close=""/)
  })

  it('gives each report an element of its own, which the runtime does not keep for the next', async () => {
    for (let tone of ['error', 'neutral'] as const) {
      let html = await drawn(
        <PageToasts tallest={83} toast={{ id: 'k7', message: 'Uloženo.', tone }} />,
      )
      assert.match(html, /<div (?=[^>]*data-toast="")[^>]*data-rmx-key="k7"/, tone)
    }
  })

  it('tells the toast of a failed page change which page this is', async () => {
    let html = await drawn(<PageToasts tallest={83} />)
    assert.deepEqual(failureProps(html), {
      isSendSaidByPage: false,
      pageHref: '/requests?state=waiting',
    })
  })

  it('takes the page’s own address over the request’s, and none where nothing shows a send', async () => {
    let own = await drawn(<PageToasts pageHref="/settings" tallest={83} />, '/settings/access')
    assert.deepEqual(failureProps(own), { isSendSaidByPage: false, pageHref: '/settings' })

    let none = await drawn(<PageToasts isSendSaidByPage pageHref={null} tallest={83} />)
    assert.deepEqual(failureProps(none), { isSendSaidByPage: true, pageHref: null })
  })

  it('leaves the failure to the dialog that stands over the page', async () => {
    let html = await drawn(<PageToasts isUnderDialog tallest={83} />)
    assert.equal(failureProps(html), null)
    assert.match(html, /role="alert"/)
  })

  it('makes room for the pair only beside a toast of its own', async () => {
    assert.equal((await drawn(<PageToasts tallest={83} />)).includes(PAIR), false)
    let html = await drawn(
      <PageToasts tallest={83} toast={{ message: 'Uloženo.', tone: 'neutral' }} />,
    )
    /* 83, the 8 between them, 103 of the failure's own, 18 under it and the page's 40. */
    assert.ok(html.includes(`${PAIR} 252px }`))
  })
})
