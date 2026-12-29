import * as assert from '@vednemesicnik/server-kit/assert.ts'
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
import { loadTheme } from '../../middleware/theme.server.ts'
import type { RemixNode } from 'remix/component'
import { SignaturePage } from './signature-page.tsx'
import { renderPages, testThemeCookie } from '../../test-middleware.server.ts'

/**
 * Rendered through the app's own stack minus what a URL has nothing to do with, the same
 * trimming `app/ui/layout/component.test.tsx` explains. `loadTheme()` is not optional: the
 * switch reads the current choice from context rather than a prop.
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
      loadTheme(testThemeCookie),
      csrf(),
    ],
  })

  router.get('/page', (context) => context.render(node))

  let response = await router.fetch(new Request('http://localhost/page'))
  assert.equal(response.status, 200)

  return await response.text()
}

/* Named rather than positional: most of these tests want one of the three and the defaults
   for the rest. */
async function signatureHtml(
  options: {
    issuerLabel?: IssuerLabel
    signature?: SignatureImage | null
    signatureError?: string
  } = {},
): Promise<string> {
  let { issuerLabel = DEFAULT_ISSUER_LABEL, signature = null, signatureError } = options

  return await pageHtml(
    <SignaturePage
      editor={EDITOR}
      issuerLabel={issuerLabel}
      orgName="Vedneměsíčník, z. s."
      signature={signature}
      signatureError={signatureError}
    />,
  )
}

describe("the page of a person's own signature", () => {
  /* Settings are the association's, and this page is no part of them: the only way to them is the
     panel's own item. */
  it('is a page of its own, marked in the foot of the panel', async () => {
    let html = await signatureHtml()

    assert.match(html, /<h1[^>]*>Váš podpis<\/h1>/)
    assert.equal([...html.matchAll(/href="\/settings"/g)].length, 1)
    assert.match(html, /<a aria-current="page"[^>]*href="\/signature"[^>]*>Váš podpis</)
  })

  /* Every control here applies on the click or brings its own button, so a page-level save would
     have nothing to cover. */
  it('has nothing waiting on a page-level save', async () => {
    let html = await signatureHtml()

    /* The signature's area and its own buttons are not that button. */
    assert.match(html, /Přetáhněte sem PNG/)
    assert.doesNotMatch(html, />Uložit</)
  })

  /*
   * The island hydrates these buttons rather than replacing them, so the no-script path
   * is not a second implementation — it is this markup, submitting the way a form does.
   * A refactor that moved the buttons into the client bundle would still paint correctly
   * in a browser and quietly leave the switch dead without one.
   */
  it('can still be switched by a browser that never runs the script', async () => {
    let html = await signatureHtml()

    assert.match(html, /action="\/signature\/preference"/)
    assert.match(html, /name="preference"[^>]*value="theme"/)
    for (let value of ['light', 'dark', 'system']) {
      assert.match(html, new RegExp(`name="value"[^>]*value="${value}"`))
    }
  })

  /*
   * The other half of the signature, and the reason it is on this page rather than on the
   * invoice form: it is a fact about the person, asked once instead of on every document
   * they write.
   */
  it('offers both forms of the word the document prints, and the stored one is pressed', async () => {
    let html = await signatureHtml({ issuerLabel: 'Vystavila' })

    assert.match(html, />Na dokladu se podepisujete jako</)
    assert.match(html, /name="preference"[^>]*value="issuer-label"/)
    for (let value of ['Vystavil', 'Vystavila']) {
      assert.match(html, new RegExp(`name="value"[^>]*value="${value}"`))
    }
    assert.match(html, /aria-pressed="true"[^>]*name="value"[^>]*value="Vystavila"/)

    /* The word the app calls this field is not the word the screen may use: a subject
       nobody is introduced to is the vice `plánovač` was retired for. */
    assert.doesNotMatch(html, /Štítek|štítek/)
  })

  /* The strip prints on no draft, so the specimen under the segment is the only place the
     choice can be read back — and it has to carry the name it will stand in front of. */
  it('shows the line the choice will print, in the name of whoever is signed in', async () => {
    let html = await signatureHtml({ issuerLabel: 'Vystavila' })

    assert.match(html, /Vystavila:<\/span><span[^>]*>Marek Vzorový</)
  })

  /*
   * Both halves of one strip, so they stand in one block and in the order the paper has
   * them: the picture, then the word that goes in front of the name.
   */
  it('keeps the choice with the signature rather than with the preferences', async () => {
    let html = await signatureHtml()

    let theme = html.indexOf('Vzhled aplikace')
    let block = html.indexOf('>Podpis<')
    let area = html.indexOf('Přetáhněte sem PNG')
    let choice = html.indexOf('Na dokladu se podepisujete jako')

    assert.ok(theme !== -1 && block !== -1 && area !== -1 && choice !== -1, 'the page lost a block')
    assert.ok(theme < block, 'the theme stands apart from the signature')
    assert.ok(block < choice && area < choice, 'the choice stands last in the signature block')
  })

  /*
   * The upload is `multipart/form-data` and its own form. Both matter: a text encoding
   * would send the file name in place of the bytes, and sharing a form with the preference
   * above it would tie an image to a request that has nothing to do with it.
   */
  it('carries the signature in a form of its own', async () => {
    let html = await signatureHtml()

    assert.match(html, /action="\/signature"[^>]*enctype="multipart\/form-data"/)
    assert.match(html, /type="file"/)
  })

  /* Odebrat is drawn only when there is something to remove — a button that cannot act is
     worse than an absent one, because it implies a signature exists. The invitation inside
     the area names the act for the same reason: there is nothing to exchange yet. */
  it('offers Odebrat only once something is stored, and says which act the area offers', async () => {
    let empty = await signatureHtml()
    assert.doesNotMatch(empty, />Odebrat</)
    assert.match(empty, /Přetáhněte sem PNG/)

    let stored = await signatureHtml({ signature: { fileName: 'podpis.png', key: 'abc123' } })
    assert.match(stored, />Odebrat</)
    assert.match(stored, /Přetáhněte sem jiný PNG/)
    assert.match(stored, /src="\/signature\/abc123"/)
  })

  /* The whole point of the area: a file is looked at before it is sent, so the server has a
     state the screen must be able to be in — and without a script it is not reachable, which
     is why the plain submit stays in the markup. */
  it('keeps a submit for a browser that never runs the script', async () => {
    assert.match(await signatureHtml(), /name="intent"[^>]*value="upload"/)
  })
})

/*
 * Two lines under the block on two different clocks — `9i`, and `9g` states it generally: the
 * top one talks about the act and is replaced by whatever the act has to say, the bottom one
 * talks about the paper and never moves. One line doing both jobs is how the sentence about
 * printing disappeared the moment somebody picked a file.
 */
describe('what the signature block says under itself', () => {
  const ON_PAPER = /Tiskne se nad vaším jménem na faktuře/
  const WITHOUT_ONE = /Bez podpisu se tiskne jen jméno\./

  it('names the condition and where it prints, when nothing has happened', async () => {
    let html = await signatureHtml()

    assert.match(html, /PNG s průhledným pozadím, nejvýš 500 kB\./)
    assert.match(html, ON_PAPER)
  })

  /* The last sentence answers "and if I upload none?" — a question already answered on a
     screen that shows one. */
  it('drops the sentence about having none once one is stored', async () => {
    assert.match(await signatureHtml(), WITHOUT_ONE)
    assert.doesNotMatch(
      await signatureHtml({ signature: { fileName: 'podpis.png', key: 'abc123' } }),
      WITHOUT_ONE,
    )
  })

  /*
   * The case that started this: a refusal takes the condition's place, because it says the
   * same thing in the imperative — but it must not take the line about the paper with it,
   * which is the only place that fact is written.
   */
  it('keeps the line about the paper under a refusal', async () => {
    let html = await signatureHtml({ signatureError: 'Podpis musí být PNG, nejvýš 500 kB.' })

    assert.match(html, /role="alert"[^>]*>Podpis musí být PNG/)
    assert.match(html, ON_PAPER)
    assert.doesNotMatch(html, /PNG s průhledným pozadím/)
  })
})
