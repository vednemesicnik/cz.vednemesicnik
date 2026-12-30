import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import { createSeedState } from '../../data/fixtures.server.ts'
import { today } from '../../domain/dates.ts'
import type { Invoice, InvoicePayment } from '../../domain/invoice.ts'
import { paymentLines } from '../../domain/invoice-email.ts'
import type { Copy } from '../../domain/invoice-recipients.ts'
import { namedAuthor } from '../../domain/person.ts'
import { renderInvoiceEmailBody } from './invoice-email-body.server.tsx'
import { SendPage } from './send-page.tsx'
import { renderPages } from '../../test-middleware.server.ts'

/**
 * The *Co odchází* card and the message it describes.
 *
 * `8b` drew this card for the first time on 11 Aug 2026 and settled what it is:
 * *"Karta zrcadlí **zprávu**, ne fakturu"* — the heading promises what will leave, so a row
 * in the card that the message will not carry makes the heading a lie. It used to print the
 * invoice's own splatnost, which on a cash invoice was exactly that.
 *
 * Both surfaces render from `paymentLines`, so they cannot structurally disagree. What these
 * pin is the part sharing a function does not give: that the card really renders every line
 * it is handed, that the two payment methods differ in the rows `8a` says they differ in, and
 * that the mark stays off a value that is a word.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

const COPIES: Copy[] = [
  { address: 'reditel@external.test', source: 'customer' },
  { address: 'fakturace@vednemesicnik.test', source: 'us' },
]

function anInvoice(payment: InvoicePayment): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return { ...issued, payment, payments: [] }
}

/** The invoice with a document filed against it — 86 016 B is the drawing's 84 kB. */
function withDocument(
  invoice: Invoice,
  recorded: { fileName: string | null; sizeBytes: number | null } = {
    fileName: 'faktura-20260009.pdf',
    sizeBytes: 86_016,
  },
): Invoice {
  return {
    ...invoice,
    versions: [
      {
        createdAt: Temporal.PlainDateTime.from('2026-08-11T09:00'),
        createdBy: namedAuthor(EDITOR.displayName),
        fileId: 'drive-1',
        fileName: recorded.fileName,
        fileUrl: 'https://drive.example/drive-1',
        id: 'dv1',
        invoiceId: invoice.id,
        sha256: 'a'.repeat(64),
        sizeBytes: recorded.sizeBytes,
        snapshot: { ...invoice, versions: [] },
        versionNumber: 1,
      },
    ],
  }
}

async function pageFor(
  invoice: Invoice,
  extra: { branch?: 'record' | 'send'; problem?: string; repair?: 'refile-document' | null } = {},
  copies: readonly Copy[] = COPIES,
): Promise<string> {
  let router = createRouter({
    middleware: [
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
    ],
  })

  router.get('/invoices/issued/x/send', (context) =>
    context.render(
      <SendPage
        branch="send"
        {...extra}
        cardEmail="ucetni@external.test"
        copies={copies}
        editor={EDITOR}
        invoice={invoice}
        isReminder={false}
        message={{
          body: 'Dobrý den,\n\nposíláme fakturu.',
          subject: `Faktura ${invoice.number}`,
          title: `Faktura ${invoice.number}`,
          to: 'ucetni@external.test',
        }}
        orgName="Vedneměsíčník, z. s."
        today={today()}
      />,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/invoices/issued/x/send'))
  assert.equal(response.status, 200)

  return await response.text()
}

/** From the card's heading to the end of the page — what this file is mostly about. */
async function cardFor(invoice: Invoice, copies: readonly Copy[] = COPIES): Promise<string> {
  let html = await pageFor(invoice, {}, copies)
  let start = html.indexOf('Co odchází')

  assert.ok(start !== -1, 'the send screen lost the card this file is about')

  return html.slice(start)
}

describe('the Co odchází card', () => {
  for (let payment of ['bank', 'cash', 'card'] as const) {
    it(`lists every line the message will carry — ${payment}`, async () => {
      let invoice = anInvoice(payment)
      let card = await cardFor(invoice)

      for (let line of paymentLines(invoice)) {
        assert.ok(card.includes(line.label), `the card left out ${line.label}`)
        assert.ok(card.includes(line.value), `the card left out the value of ${line.label}`)
      }
    })
  }

  /*
   * The rows the two methods differ in, named rather than derived — `8a` decides these, and
   * a test that recomputed them from `paymentLines` would agree with any answer at all.
   */
  it('drops the payment coordinates when the money changes hands', async () => {
    let card = await cardFor(anInvoice('cash'))

    assert.ok(!card.includes('Splatnost'), 'the card promises a row the message will not carry')
    assert.ok(!card.includes('Číslo účtu'))
    assert.ok(!card.includes('Variabilní symbol'))
    assert.ok(card.includes('Způsob úhrady'), 'the card hides what the message will say instead')
  })

  it('keeps them where the money travels', async () => {
    let card = await cardFor(anInvoice('bank'))

    assert.ok(card.includes('Splatnost'))
    assert.ok(card.includes('Číslo účtu'))
    assert.ok(card.includes('Variabilní symbol'))
    assert.ok(!card.includes('Způsob úhrady'), 'a transfer says it in the sentence, not in a row')
  })

  /* The card is the envelope above the rule and the money below it (`8b`). */
  it('names the addressee and every copy', async () => {
    let card = await cardFor(anInvoice('bank'))

    assert.ok(card.includes('ucetni@external.test'))
    for (let copy of COPIES) assert.ok(card.includes(copy.address), `the card lost ${copy.address}`)
  })

  it('leaves the Kopie row out rather than drawing it empty', async () => {
    let card = await cardFor(anInvoice('bank'), [])

    assert.ok(!card.includes('Kopie'), 'a row with nothing in it is worse than no row')
  })

  /* `Hotově` is a word, so it takes neither the tabular figures nor the nowrap (Tokeny 04). */
  it('marks the figures and leaves the mark off the method', async () => {
    let card = await cardFor(anInvoice('cash'))
    let method = /Způsob úhrady<\/span>\s*<span([^>]*)>/.exec(card)?.[1] ?? ''

    assert.ok(card.includes('class="num"'), 'the amount lost its mark')
    assert.ok(!method.includes('num'), '`Hotově` took the tabular figures')
  })
})

/**
 * The banner a refused send leaves behind, and the one refusal that has a button.
 *
 * `8b` puts the repair inside the banner and leaves *Odeslat* lit: the block is held by the
 * send path, so a dead button would assert something about a file the app has not looked at
 * since that attempt — and the state can end without it, when somebody puts the right file
 * back on Drive.
 */
describe('the way out of a refused send', () => {
  async function bannerFor(repair: 'refile-document' | null): Promise<string> {
    let html = await pageFor(anInvoice('bank'), { problem: 'Zpráva neodešla — …', repair })
    let banner = /role="alert"[\s\S]*?<\/div>\s*<\/div>|role="alert"[\s\S]*?<\/div>/.exec(html)?.[0]

    assert.ok(banner, 'the screen drew no banner for a refused send')
    return banner
  }

  it('offers to make the document again when that is what went wrong', async () => {
    let banner = await bannerFor('refile-document')

    assert.ok(banner.includes('Vystavit dokument znovu'))
    assert.match(banner, /formaction="[^"]*\/refile"/)
  })

  /* The repair posts the send form, so what was written travels with it. */
  it('sends the written message along with the repair', async () => {
    let html = await pageFor(anInvoice('bank'), {
      problem: 'Zpráva neodešla — …',
      repair: 'refile-document',
    })
    let button = /<button[^>]*formaction="[^"]*\/refile"[^>]*>/.exec(html)?.[0]
    let form = /<form[^>]*action="[^"]*\/send"[^>]*>/.exec(html)?.[0]

    assert.ok(button && form, 'the screen lost the repair or the send form')
    let formId = /id="([^"]+)"/.exec(form)?.[1]
    assert.ok(formId, 'the send form has no id for the repair to name')
    assert.ok(
      button.includes(`form="${formId}"`),
      'the repair submits something other than the message',
    )
    assert.ok(button.includes('formnovalidate'), 'a half-typed address would block the repair')
  })

  /* A button under "the customer has no address" would promise a fix the app cannot make. */
  it('offers nothing for a refusal it cannot repair', async () => {
    let banner = await bannerFor(null)

    assert.ok(!banner.includes('Vystavit dokument znovu'))
  })

  /* The `<style>` block goes first: the button styles carry a `&:disabled` rule, and this
     is about the markup rather than about what CSS would do to it. */
  it('leaves Odeslat lit either way', async () => {
    let html = await pageFor(anInvoice('bank'), {
      problem: 'Zpráva neodešla — …',
      repair: 'refile-document',
    })
    let body = html.replace(/<style[^>]*>[\s\S]*?<\/style>/g, '')

    assert.ok(body.includes('Odeslat'), 'the screen lost the button this is about')
    assert.ok(!body.includes('disabled'), 'a dead button asserts what the app has not checked')
  })
})

/**
 * The last look before the press (`8b`).
 *
 * *Otevřít PDF* is the filed file, not the redrawing from data that `7k` keeps the word
 * *Náhled* for — so the name matters as much as the target. It opens a new panel because
 * the send screen has to stay standing with the written message on it; that is the whole
 * premise of the failure page the route answers with.
 */
describe('the link to the filed document', () => {
  it('opens the document itself, in a panel of its own', async () => {
    let invoice = anInvoice('bank')
    let card = await cardFor(invoice)
    let link = /<a\b[^>]*>\s*Otevřít PDF\s*<\/a>/.exec(card)?.[0]

    assert.ok(link, 'the card offers no way to look at what is about to be sent')
    assert.match(link, /href="[^"]*\/document\?mode=inline"/)
    assert.match(link, /target="_blank"/)
    assert.match(link, /rel="noopener"/)
  })

  /* `7k` keeps *Náhled* for the sheet redrawn from data, and an attachment is not that. */
  it('does not call the filed file a Náhled', async () => {
    let card = await cardFor(anInvoice('bank'))

    assert.ok(!card.includes('Náhled'), 'the card blurs the redrawing and the filed file')
  })
})

/**
 * What is going out, named on both surfaces `8b` draws it on: the strip under the message
 * and the `Příloha` row on the card.
 *
 * Both are drawn from what filing wrote down, so a document filed before the render
 * reported a name is the phase without the row — the sentence and the link stay where the
 * drawing's first column has them, and nothing goes to Drive to find out what it missed.
 */
describe('the attachment', () => {
  it('names the file and its size on both surfaces', async () => {
    let page = await pageFor(withDocument(anInvoice('bank')))

    assert.equal(page.match(/faktura-20260009\.pdf/g)?.length, 2, 'the card and the strip')
    assert.equal(page.match(/84 kB/g)?.length, 2)
    assert.ok(page.includes('Příloha'), 'the card lost the row')
    assert.ok(page.includes('přiloží se automaticky'), 'the strip lost its note')
  })

  /* `8b`: *"věta o automatické příloze vypadne — řádek říká totéž jmenovitě."* */
  it('drops the sentence the row now says by name', async () => {
    let page = await pageFor(withDocument(anInvoice('bank')))

    assert.ok(!page.includes('PDF se přiloží samo'))
  })

  /*
   * Neither state says it: where the QR is is a fact about the document, and this card
   * lists the message. `8a` tells the person who will pay, in the body of the e-mail.
   *
   * The sentence rather than the letters: `QR` alone also appears in a comment in the
   * token sheet, which the page carries in its `<style>`.
   */
  it('says nothing about the QR in either state', async () => {
    for (let invoice of [anInvoice('bank'), withDocument(anInvoice('bank'))]) {
      assert.ok(!(await pageFor(invoice)).includes('QR platba'))
    }
  })

  /* One link, wherever it is standing: two would be an offer to work out how they differ. */
  it('keeps a single Otevřít PDF, in the row rather than under the sentence', async () => {
    let filed = await pageFor(withDocument(anInvoice('bank')))
    let unrecorded = await pageFor(anInvoice('bank'))

    assert.equal(filed.match(/Otevřít PDF/g)?.length, 1)
    assert.equal(unrecorded.match(/Otevřít PDF/g)?.length, 1)
    assert.ok(!filed.includes('otevře se v novém panelu'), 'the row carries no hint')
  })

  it('stays on the sentence for a document filed before either was recorded', async () => {
    let page = await pageFor(withDocument(anInvoice('bank'), { fileName: null, sizeBytes: null }))

    assert.ok(!page.includes('Příloha'), 'a row with nothing in it is worse than no row')
    assert.ok(page.includes('PDF se přiloží samo'))
  })

  /* A size is the trailer of the row, not its subject — the name alone is enough to draw. */
  it('draws the row on a name whose size went unrecorded', async () => {
    let page = await pageFor(
      withDocument(anInvoice('bank'), { fileName: 'faktura-20260009.pdf', sizeBytes: null }),
    )

    assert.ok(page.includes('Příloha'))
    assert.ok(!page.includes(' kB'), 'a size nobody wrote down must not be drawn as one')
  })
})

/**
 * The promise itself, end to end: every row the card shows is a row the rendered message
 * actually contains. Sharing `paymentLines` makes this true by construction — but the
 * construction is what a later change would break, and this is what would notice.
 */
describe('the card against the message it describes', () => {
  for (let payment of ['bank', 'cash'] as const) {
    it(`shows nothing the message leaves out — ${payment}`, async () => {
      let invoice = anInvoice(payment)
      let card = await cardFor(invoice)
      let html = await renderInvoiceEmailBody({
        invoice,
        message: 'Dobrý den,\n\nposíláme fakturu.',
        title: `Faktura ${invoice.number}`,
      })

      for (let label of ['Splatnost', 'Číslo účtu', 'Variabilní symbol', 'Způsob úhrady']) {
        assert.equal(
          card.includes(label),
          html.includes(label),
          `the card and the message disagree about ${label}`,
        )
      }
    })
  }
})
