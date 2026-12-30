import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import type { IssuerLabel, SignatureImage } from '../../domain/invoice.ts'
import { DEFAULT_ISSUER_LABEL } from '../../domain/invoice.ts'
import { SIGNATURE_REFUSED } from '../../domain/public/signature-upload.ts'
import type { RemixNode } from 'remix/component'
import { SignaturePage } from './signature-page.tsx'
import { renderPages } from '../../test-middleware.server.ts'
import { mainOf } from '../../test-html.ts'

/**
 * Rendered through the app's own stack minus what a URL has nothing to do with, the same
 * trimming `app/ui/layout/component.test.tsx` explains.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

async function pageHtml(node: RemixNode): Promise<string> {
  let router = createRouter({
    middleware: [
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
    ],
  })

  router.get('/page', (context) => context.render(node))

  let response = await router.fetch(new Request('http://localhost/page'))
  assert.equal(response.status, 200)

  return await textOf(response)
}

/* Named rather than positional: most of these tests want one of the three and the defaults
   for the rest. */
async function signatureHtml(
  options: {
    issuerLabel?: IssuerLabel
    signature?: SignatureImage | null
    uploadError?: string
  } = {},
): Promise<string> {
  let { issuerLabel = DEFAULT_ISSUER_LABEL, signature = null, uploadError } = options

  return await pageHtml(
    <SignaturePage
      editor={EDITOR}
      issuerLabel={issuerLabel}
      signature={signature}
      uploadError={uploadError}
    />,
  )
}

describe("the page of a person's own signature", () => {
  /* Settings are the association's, and this page is no part of them: the only way to them is the
     panel's own item. */
  it('is a page of its own, marked in the foot of the panel', async () => {
    let html = await signatureHtml()

    assert.match(html, /<h1[^>]*>Váš podpis<\/h1>/)
    assert.doesNotMatch(mainOf(html), /href="\/settings"/)
    assert.match(html, /<a aria-current="page"[^>]*href="\/signature"[^>]*>Váš podpis</)
  })

  /*
   * The upload is `multipart/form-data` and its own form. Both matter: a text encoding
   * would send the file name in place of the bytes, and the row under it has
   * nothing to do with an image.
   */
  it('carries the signature in a form of its own', async () => {
    let html = await signatureHtml()

    assert.match(html, /action="\/signature"[^>]*enctype="multipart\/form-data"/)
    assert.match(html, /type="file"/)
  })

  /* A button that cannot act would imply that a signature exists. */
  it('offers Odebrat only once something is stored', async () => {
    assert.doesNotMatch(await signatureHtml(), />Odebrat</)

    let stored = await signatureHtml({ signature: { fileName: 'podpis.png', key: 'abc123' } })
    assert.match(stored, />Odebrat</)
    assert.match(stored, /<img[^>]*alt="Uložený podpis"[^>]*src="\/signature\/abc123"/)
  })

  /* The whole point of the area: a file is looked at before it is sent, so the server has a
     state the screen must be able to be in — and without a script it is not reachable, which
     is why the plain submit stays in the markup. */
  it('keeps a submit for a browser that never runs the script', async () => {
    assert.match(await signatureHtml(), /name="intent"[^>]*value="upload"/)
  })
})

/* The upper line under the area is about the file and gives way to nothing: a refusal stands beside
   the condition it repeats. The lower one is about the paper and never moves. */
describe('what stands under the area', () => {
  const CONDITION = /Soubor PNG, nejvýš 500 kB\. Pokud má obrázek pozadí, vytiskne se i s ním\./
  const ON_PAPER = /Na dokladu se nad vaším jménem vytiskne podpis uložený ve chvíli/

  it('is the condition and where the picture prints, a refusal above them', async () => {
    for (let uploadError of [undefined, SIGNATURE_REFUSED]) {
      let html = await signatureHtml({ uploadError })

      assert.match(html, CONDITION)
      assert.match(html, ON_PAPER)
      assert.equal(/Vyberte soubor PNG/.test(html), uploadError !== undefined)
    }
  })
})
