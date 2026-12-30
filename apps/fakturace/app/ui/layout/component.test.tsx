import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import { renderPages } from '../../test-middleware.server.ts'
import { Layout, type LayoutProps } from './component.tsx'

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

/** A page in the app's frame, drawn with only what the frame reads of the request. */
async function page(props: Partial<LayoutProps> = {}): Promise<string> {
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
        editor={EDITOR}
        section="invoices"
        title="Faktury"
        {...props}
      />,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/invoices/issued'))
  assert.equal(response.status, 200)
  return await response.text()
}

/** What `element` holds, from its opening tag to the end of the first such element. */
function insideOf(html: string, element: string): string {
  let [, inside] = new RegExp(`<${element}[ >](.*?)</${element}>`, 's').exec(html) ?? []
  assert.ok(inside !== undefined, `the page has no <${element}>`)
  return inside
}

describe('Layout', () => {
  it("draws the page's title in its main", async () => {
    let html = await page()

    assert.match(insideOf(html, 'main'), /<h1[^>]*>Faktury<\/h1>/)
    assert.equal(html.match(/<h1/g)?.length, 1)
  })

  it("leaves the title to a page made of the package's parts", async () => {
    let html = await page({ children: <h1>Nastavení</h1>, hasOwnHead: true })

    assert.equal(html.match(/<h1/g)?.length, 1)
    assert.doesNotMatch(html, /data-old-look=""/)
  })

  it('signs out by a form, without asking', async () => {
    assert.match(insideOf(await page(), 'aside'), /<form[^>]*action="\/sign-out"[^>]*method="post"/)
  })

  it('has the page out of reach under a dialog, and the dialog outside it', async () => {
    assert.doesNotMatch(await page(), /<div inert/)

    let html = await page({ dialog: <div role="dialog">Ze které faktury?</div> })
    assert.match(html, /<div inert/)
    assert.ok(html.indexOf('role="dialog"') > html.indexOf('</main>'))
  })

  /* Once per document is why it is here rather than on `RowActions`, which the invoice table
     draws for every row. */
  it("binds the menus' way out once", async () => {
    let scripts = [...(await page()).matchAll(/<script>(.*?)<\/script>/gs)].filter(([, body]) =>
      body!.includes('[data-menu][open]'),
    )

    assert.equal(scripts.length, 1)
    for (let gesture of ['click', 'focusin', 'keydown', 'toggle']) {
      assert.equal(scripts[0]![1]!.split(`addEventListener("${gesture}"`).length, 2, gesture)
    }
  })
})
