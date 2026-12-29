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
import { render } from '../../middleware/render.tsx'
import { loadTheme } from '../../middleware/theme.server.ts'
import type { RemixNode } from 'remix/component'
import { AccountPage, type SignInRow } from './account.tsx'

/**
 * The one section with no `Uložit`, and the reason it can have none: everything on it either
 * applies on the click or carries its own button.
 *
 * Rendered through the app's own stack minus what a URL has nothing to do with, the same
 * trimming `app/ui/layout/component.test.tsx` explains. `loadTheme()` is not optional: the
 * switch reads the current choice from context rather than a prop.
 */

const EDITOR = { displayName: 'Marek Vzorový', email: 'marek@vednemesicnik.test' }

async function pageHtml(node: RemixNode): Promise<string> {
  let router = createRouter({
    middleware: [
      render(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      loadTheme(),
      csrf(),
    ],
  })

  router.get('/page', (context) => context.render(node))

  let response = await router.fetch(new Request('http://localhost/page'))
  assert.equal(response.status, 200)

  return await response.text()
}

/** One live sign-in, this one, unless a test wants a list to look at. */
const THIS_DEVICE: SignInRow = {
  current: true,
  device: 'Chrome · macOS',
  id: 'session-here',
  lastSeen: 'dnes, 13:20',
}

function elsewhere(id: string, device: string): SignInRow {
  return { current: false, device, id, lastSeen: '15. 8. 2026, 19:05' }
}

/* Named rather than positional: most of these tests want one of the four and the defaults
   for the rest, and a call reading `(null, [THIS_DEVICE], '…')` says nothing about which is
   which. */
async function accountHtml(
  options: {
    issuerLabel?: IssuerLabel
    signature?: SignatureImage | null
    signatureError?: string
    signIns?: readonly SignInRow[]
  } = {},
): Promise<string> {
  let {
    issuerLabel = DEFAULT_ISSUER_LABEL,
    signature = null,
    signatureError,
    signIns = [THIS_DEVICE],
  } = options

  return await pageHtml(
    <AccountPage
      editor={EDITOR}
      issuerLabel={issuerLabel}
      orgName="Vedneměsíčník, z. s."
      signature={signature}
      signatureError={signatureError}
      signIns={signIns}
    />,
  )
}

describe('the account section', () => {
  it('says where it sits, because it is a step below Nastavení', async () => {
    let html = await accountHtml()

    assert.match(html, /href="\/settings"[^>]*>Nastavení</)
    assert.match(html, />Váš účet</)
  })

  /*
   * The reason the section exists at all. Every control here either applies on the click or
   * brings its own button, so a page-level save would have nothing to cover — and its
   * presence is exactly what forced the design to write a sentence explaining which half of
   * a page a button applied to.
   */
  it('has nothing waiting on a page-level save', async () => {
    let html = await accountHtml()

    /* The signature's area and its own buttons are not that button. */
    assert.match(html, /Přetáhněte sem PNG/)
    assert.doesNotMatch(html, />Uložit</)
  })

  /*
   * The panel carries an `Odhlásit se` of its own on every page, so the plain word is no
   * evidence — what belongs to this card is the button that posts straight to the
   * sign-out route rather than opening the panel's confirmation.
   */
  it('is where the switch and the plain way out are', async () => {
    let html = await accountHtml()

    assert.match(html, /Vzhled aplikace/)
    assert.match(html, /action="\/sign-out"/)
  })

  /*
   * The island hydrates these buttons rather than replacing them, so the no-script path
   * is not a second implementation — it is this markup, submitting the way a form does.
   * A refactor that moved the buttons into the client bundle would still paint correctly
   * in a browser and quietly leave the switch dead without one.
   */
  it('can still be switched by a browser that never runs the script', async () => {
    let html = await accountHtml()

    assert.match(html, /action="\/settings\/preference"/)
    assert.match(html, /name="preference"[^>]*value="theme"/)
    for (let value of ['light', 'dark', 'system']) {
      assert.match(html, new RegExp(`name="value"[^>]*value="${value}"`))
    }
  })

  /*
   * The other half of the signature, and the reason it is on this card rather than on the
   * invoice form: it is a fact about the person, asked once instead of on every document
   * they write.
   */
  it('offers both forms of the word the document prints, and the stored one is pressed', async () => {
    let html = await accountHtml({ issuerLabel: 'Vystavila' })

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
    let html = await accountHtml({ issuerLabel: 'Vystavila' })

    assert.match(html, /Vystavila:<\/span><span[^>]*>Marek Vzorový</)
  })

  /*
   * Both halves of one strip, so they stand in one block and in the order the paper has
   * them: the picture, then the word that goes in front of the name.
   */
  it('keeps the choice with the signature rather than with the preferences', async () => {
    let html = await accountHtml()

    let theme = html.indexOf('Vzhled aplikace')
    let block = html.indexOf('>Podpis<')
    let area = html.indexOf('Přetáhněte sem PNG')
    let choice = html.indexOf('Na dokladu se podepisujete jako')

    assert.ok(theme !== -1 && block !== -1 && area !== -1 && choice !== -1, 'the card lost a block')
    assert.ok(theme < block, 'the preferences come first, as `9i` draws them')
    assert.ok(block < choice && area < choice, 'the choice stands last in the signature block')
  })

  /*
   * The upload is `multipart/form-data` and its own form. Both matter: a text encoding
   * would send the file name in place of the bytes, and sharing a form with the preference
   * above it would tie an image to a request that has nothing to do with it.
   */
  it('carries the signature in a form of its own', async () => {
    let html = await accountHtml()

    assert.match(html, /action="\/settings\/account\/signature"[^>]*enctype="multipart\/form-data"/)
    assert.match(html, /type="file"/)
  })

  /* Odebrat is drawn only when there is something to remove — a button that cannot act is
     worse than an absent one, because it implies a signature exists. The invitation inside
     the area names the act for the same reason: there is nothing to exchange yet. */
  it('offers Odebrat only once something is stored, and says which act the area offers', async () => {
    let empty = await accountHtml()
    assert.doesNotMatch(empty, />Odebrat</)
    assert.match(empty, /Přetáhněte sem PNG/)

    let stored = await accountHtml({ signature: { fileName: 'podpis.png', key: 'abc123' } })
    assert.match(stored, />Odebrat</)
    assert.match(stored, /Přetáhněte sem jiný PNG/)
    assert.match(stored, /src="\/settings\/signature\/abc123"/)
  })

  /* The whole point of the area: a file is looked at before it is sent, so the server has a
     state the screen must be able to be in — and without a script it is not reachable, which
     is why the plain submit stays in the markup. */
  it('keeps a submit for a browser that never runs the script', async () => {
    assert.match(await accountHtml(), /name="intent"[^>]*value="upload"/)
  })
})

/*
 * The fourth block, and the one rule about it that is easy to get wrong: the row being read
 * from is marked and has no control at all — `Odhlásit` at the top of the card is that
 * row's way out, and a second one under a second name would be a second act.
 */
describe('the sign-ins on the account', () => {
  it('says what it is and how long it lasts', async () => {
    let html = await accountHtml()

    assert.match(html, />Přihlášení</)
    assert.match(html, /Přihlášení vydrží 12 hodin od poslední aktivity/)
    assert.match(html, /Chrome · macOS/)
    assert.match(html, /naposledy aktivní dnes, 13:20/)
  })

  it('stands even when there is only one', async () => {
    let html = await accountHtml({ signIns: [THIS_DEVICE] })

    assert.match(html, />toto zařízení</)
    assert.doesNotMatch(html, /name="session"/)
  })

  it('offers a way out of every row but this one', async () => {
    let html = await accountHtml({ signIns: [THIS_DEVICE, elsewhere('phone', 'Safari · iPhone')] })

    assert.match(html, /name="session"[^>]*value="phone"/)
    assert.equal([...html.matchAll(/>Ukončit</g)].length, 1)
  })

  /* One foreign sign-in and the button would do exactly what the word in that row does. */
  it('holds the button back until two rows would go at once', async () => {
    let one = await accountHtml({ signIns: [THIS_DEVICE, elsewhere('phone', 'Safari · iPhone')] })
    assert.doesNotMatch(one, />Ukončit ostatní přihlášení</)

    let two = await accountHtml({
      signIns: [
        THIS_DEVICE,
        elsewhere('phone', 'Safari · iPhone'),
        elsewhere('desk', 'Edge · Windows'),
      ],
    })
    assert.match(two, />Ukončit ostatní přihlášení</)
    /* The question's own path, and `data-ask` so the island can take the click over — the card
       is a state and has no address of its own (`10a`). */
    assert.match(two, /<a[^>]*data-ask[^>]*href="\/settings\/account\/sessions\/revoke-others"/)
  })

  it('draws no card over the rows it asks about', async () => {
    let html = await accountHtml({
      signIns: [
        THIS_DEVICE,
        elsewhere('phone', 'Safari · iPhone'),
        elsewhere('desk', 'Edge · Windows'),
      ],
    })

    assert.doesNotMatch(html, /role="dialog"/)
    assert.doesNotMatch(html, /<div inert[\s>]/)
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
    let html = await accountHtml()

    assert.match(html, /PNG s průhledným pozadím, nejvýš 500 kB\./)
    assert.match(html, ON_PAPER)
  })

  /* The last sentence answers "and if I upload none?" — a question already answered on a
     screen that shows one. */
  it('drops the sentence about having none once one is stored', async () => {
    assert.match(await accountHtml(), WITHOUT_ONE)
    assert.doesNotMatch(
      await accountHtml({ signature: { fileName: 'podpis.png', key: 'abc123' } }),
      WITHOUT_ONE,
    )
  })

  /*
   * The case that started this: a refusal takes the condition's place, because it says the
   * same thing in the imperative — but it must not take the line about the paper with it,
   * which is the only place that fact is written.
   */
  it('keeps the line about the paper under a refusal', async () => {
    let html = await accountHtml({ signatureError: 'Podpis musí být PNG, nejvýš 500 kB.' })

    assert.match(html, /role="alert"[^>]*>Podpis musí být PNG/)
    assert.match(html, ON_PAPER)
    assert.doesNotMatch(html, /PNG s průhledným pozadím/)
  })
})
