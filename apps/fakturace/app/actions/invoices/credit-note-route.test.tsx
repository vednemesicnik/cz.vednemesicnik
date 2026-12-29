import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { Session } from 'remix/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import { AUTHORIZATION_TTL_MS, EDITOR_SESSION_KEY } from '../../auth/session.server.ts'
import type { StoredEditor } from '../../auth/session.server.ts'
import { createSeedState } from '../../data/fixtures.server.ts'
import { createInMemoryInvoiceRepository } from '../../data/in-memory-invoice-repository.server.ts'
import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { repositoryError } from '../../data/invoice-repository.ts'
import { documentFileName } from '../../domain/document-name.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { CORRECTION_REASONS } from '../../domain/invoice.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { MailSend } from '../../gas/mail-send.server.ts'
import { loadAuth } from '../../middleware/auth.server.ts'
import { loadDocuments } from '../../middleware/documents.server.ts'
import { loadMail } from '../../middleware/mail.server.ts'
import { catchProblems } from '../../middleware/problems.server.tsx'
import { render } from '../../middleware/render.tsx'
import { loadRepository } from '../../middleware/repository.server.ts'
import { loadTheme } from '../../middleware/theme.server.ts'
import { takeToasts } from '../../middleware/toasts.server.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'
import controller from './controller.tsx'

/**
 * *Vystavit opravný doklad* at its own address, driven through the real routes.
 *
 * It was the sixth confirmation until 12 Sep 2026 and its checks lived beside the other five.
 * What separates it now is that the same path answers a **screen** rather
 * than a question, so the things worth pinning are the ones a card would have got wrong — the
 * page around the form, the acts in the head instead of a footer, and a refusal that has no card
 * to come back into.
 *
 * The repeat check is here rather than in the contract suite because the half that suite cannot
 * see is that the controller **forwards** the key the form was drawn with. This is the one
 * act whose press inserts a document, so dropping the field would spend a second `ODD` number
 * and still typecheck.
 */

const EDITOR = { displayName: 'Marek Vzorový', email: 'marek@vednemesicnik.test' }

const SIGN_IN_PROBE = '/__seed-session'

/**
 * Issuing files the document, so the act reaches the converter and a stub has to answer.
 *
 * `fetchPdf` throws rather than answering: nothing on this path reads a filed document back,
 * and a stub that quietly returns bytes would let a call nobody meant to make pass unnoticed.
 */
const PDF: InvoicePdf = {
  async fetchPdf() {
    throw new Error('issuing a corrective document never fetches a filed one')
  },
  async render(document) {
    return {
      fileId: `drive-${document.version ?? 1}`,
      fileUrl: `https://drive.example/${document.version ?? 1}`,
      ok: true,
      sha256: 'c'.repeat(64),
    }
  },
}

function testRouter(repository = createInMemoryInvoiceRepository(createSeedState())) {
  let router = createRouter<AppContext>({
    middleware: [
      render(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
      loadAuth(async () => ({ allowed: true, editor: EDITOR })),
      loadRepository(repository),
      loadDocuments(PDF),
      loadMail({} as MailSend),
      catchProblems(),
      takeToasts(),
      loadTheme(),
    ],
  })

  router.get(SIGN_IN_PROBE, (context) => {
    context.get(Session)?.set(EDITOR_SESSION_KEY, {
      authorizedUntil: Date.now() + AUTHORIZATION_TTL_MS,
      displayName: EDITOR.displayName,
      email: EDITOR.email,
      id: 'a1',
    } satisfies StoredEditor)

    return new Response(null, { status: 204 })
  })

  router.map(routes.invoices, controller)

  return router
}

async function browserWithSession(router: ReturnType<typeof testRouter>) {
  let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
  let setCookie = seeded.headers.get('Set-Cookie')
  assert.ok(setCookie, 'the probe route stored no session')

  return setCookie.slice(0, setCookie.indexOf(';'))
}

/** The fixtures' issued invoice, which a corrective document can be issued against. */
function anInvoice(): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return issued
}

/** The fixtures' draft, which `assertCorrectable` refuses — a rule about the doklad, not a field. */
function aDraft(): Invoice {
  let draft = createSeedState().invoices.find((invoice) => invoice.number === null)
  assert.ok(draft, 'the fixtures no longer contain a draft')

  return draft
}

function addressOf(invoice: Invoice): string {
  return routes.invoices.creditNote.href({ id: invoice.id })
}

async function openAt(path: string, repository?: InvoiceRepository): Promise<Response> {
  let router = repository === undefined ? testRouter() : testRouter(repository)
  let cookie = await browserWithSession(router)

  return await router.fetch(new Request(`http://localhost${path}`, { headers: { cookie } }))
}

/**
 * Submits the screen's form, the way a browser does — with the token off the form itself.
 *
 * `actKey` is read back from the drawn form unless the caller names one, because that is the
 * whole of what a repeat is: the same key posted twice.
 */
async function submitAt(
  invoice: Invoice,
  fields: Record<string, string>,
  repository?: InvoiceRepository,
): Promise<Response> {
  let router = repository === undefined ? testRouter() : testRouter(repository)
  let cookie = await browserWithSession(router)
  let path = addressOf(invoice)

  let opened = await router.fetch(new Request(`http://localhost${path}`, { headers: { cookie } }))
  let html = await opened.text()
  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(html)
  assert.ok(token, 'the screen rendered no CSRF token')

  let body = new URLSearchParams({ ...fields, _csrf: token[1]! })

  return await router.fetch(
    new Request(`http://localhost${path}`, {
      body,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie },
      method: 'POST',
    }),
  )
}

describe('the corrective document at its own address', () => {
  /*
   * The act's title is the **page's** heading, and its form stands in the page's body.
   *
   * Not a check for `<dialog>` anywhere in the document: the shell draws one empty card on every
   * screen an editor sees, so the tag is always there. What says this is not a card is where
   * this act's own markup sits — above that element rather than inside it.
   */
  it('answers the GET with a screen and not with a question', async () => {
    let response = await openAt(addressOf(anInvoice()))
    let html = await response.text()

    assert.equal(response.status, 200)
    assert.match(html, /<h1[^>]*>Opravný doklad k faktuře/, 'the act has not got the page heading')
    assert.ok(
      html.indexOf('id="credit-note-form"') < html.indexOf('<dialog'),
      'the form is drawn inside the shell’s card rather than on the page',
    )
  })

  /* `10a`, *Obrazovka aktu*: the step is the last crumb, a noun and not the verb on the button —
     which is the one thing that separates this trail from the five the cards still draw. */
  it('ends its trail in the noun, keeping the verb on the button', async () => {
    let html = await (await openAt(addressOf(anInvoice()))).text()

    assert.ok(html.includes('Opravný doklad'), 'the last crumb is missing')
    assert.ok(html.includes('>Vystavit opravný doklad<'), 'the verb is not on a control of its own')
  })

  /*
   * The acts stand in the head and reach the form through `form=`, so they are ordinary submits
   * with no script involved — and there is no second pair under the form, which is the shape the
   * card had and the one thing this surface must not inherit.
   */
  it('puts its act in the head, reaching the form, and draws no footer', async () => {
    let html = await (await openAt(addressOf(anInvoice()))).text()

    assert.match(html, /<button[^>]*form="credit-note-form"[^>]*type="submit"/)
    assert.equal(
      html.split(/<button[^>]*type="submit"/).length - 1,
      1,
      'the screen draws a second confirm, so the card’s footer came with it',
    )
  })

  it('has nothing to draw about a document that does not exist', async () => {
    let response = await openAt(routes.invoices.creditNote.href({ id: 'no-such-invoice' }))

    assert.equal(response.status, 404)
  })

  /* Two openings are two acts, so the key belongs to the drawing and not to the invoice. */
  it('mints a fresh key every time the form is drawn', async () => {
    let keyIn = (html: string) => /name="actKey"[^>]*value="([^"]+)"/.exec(html)?.[1] ?? null
    let path = addressOf(anInvoice())

    let first = keyIn(await (await openAt(path)).text())
    let second = keyIn(await (await openAt(path)).text())

    assert.ok(first, 'the screen drew no key, so its press cannot be recognised again')
    assert.notEqual(first, second, 'two drawings of the form shared one key')
  })

  /*
   * Where the act lands, and it is not where the card landed. The card carried a `from` its
   * island had set from the address underneath; a screen has no island, so there is nothing to
   * come back to — and `7j` draws the corrective doklad as what this screen produces.
   */
  it('lands on the document it just issued', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let invoice = anInvoice()

    let response = await submitAt(
      invoice,
      {
        amount: '1 200',
        issueDate: '2026-08-14',
        customReason: 'Chybná sazba',
        reason: 'Jiný důvod',
      },
      repository,
    )

    assert.equal(response.status, 303)

    let against = (await repository.listInvoices(2026)).filter(
      (document) => document.corrects?.id === invoice.id,
    )
    assert.equal(against.length, 1, 'the press issued no corrective document')
    assert.equal(
      response.headers.get('Location'),
      routes.invoices.detail.href({ id: against[0]!.id }),
      'the act landed somewhere other than the document it issued',
    )
  })

  /* `7i`: the amount is typed positive and the direction is the sign. A decrease is the default. */
  it('issues the direction the form chose, with the due date only an increase takes', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let invoice = anInvoice()

    await submitAt(
      invoice,
      {
        amount: '1 200',
        dueDate: '2026-08-10',
        issueDate: '2026-08-14',
        customReason: 'Sleva',
        reason: 'Jiný důvod',
      },
      repository,
    )
    await submitAt(
      invoice,
      {
        amount: '3 500',
        direction: 'increase',
        dueDate: '2026-08-28',
        issueDate: '2026-08-14',
        customReason: 'Chyba v částce',
        reason: 'Jiný důvod',
      },
      repository,
    )

    let [decrease, increase] = (await repository.listInvoices(2026))
      .filter((document) => document.corrects?.id === invoice.id)
      .toSorted((left, right) => (left.number ?? '').localeCompare(right.number ?? ''))

    assert.equal(decrease?.total, -1200_00)
    assert.equal(decrease?.dueDate.toString(), '2026-08-14', 'a decrease took a term')
    assert.equal(increase?.total, 3500_00)
    assert.equal(increase?.payment, 'bank')
    assert.equal(increase?.dueDate.toString(), '2026-08-28')
  })

  it('draws the direction first and the due date after the issue date', async () => {
    let html = await (await openAt(addressOf(anInvoice()))).text()

    assert.match(html, /name="direction"[^>]*value="decrease"/)
    assert.ok(
      html.indexOf('Směr opravy') < html.indexOf('Důvod opravy'),
      'the direction is not the first field',
    )
    assert.ok(
      html.indexOf('name="issueDate"') < html.indexOf('name="dueDate"'),
      'the due date stands before the issue date',
    )
  })

  /*
   * The half the contract suite cannot see: that the controller forwards the key the
   * form was drawn with. One repository across both answers, because that is what a second press
   * of one form is — the same store, the same key, a fresh request.
   */
  it('issues one document when the same press is made twice', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let invoice = anInvoice()
    let answer = {
      actKey: 'press-1',
      amount: '1 200',
      issueDate: '2026-08-14',
      customReason: 'Chybná sazba',
      reason: 'Jiný důvod',
    }

    let first = await submitAt(invoice, answer, repository)
    let again = await submitAt(invoice, answer, repository)

    assert.equal(first.status, 303)
    assert.equal(
      again.headers.get('Location'),
      first.headers.get('Location'),
      'the repeat landed somewhere other than the document the first press issued',
    )

    let against = (await repository.listInvoices(2026)).filter(
      (document) => document.corrects?.id === invoice.id,
    )
    assert.equal(against.length, 1, 'the second press spent a second number out of the ODD run')
    assert.equal(
      against[0]!.versions.length,
      1,
      'the repeat filed a second version against a document nobody changed',
    )
  })

  /*
   * `7j` puts *Stáhnout PDF* in the menu and `7d` keeps the item only where a filed version
   * exists, so the two together make filing part of issuing rather than something the first
   * send does. It is also what the send needs: `deliverInvoice` refuses a document with
   * nothing to attach.
   */
  it('files the document it issues, under the corrective name', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let invoice = anInvoice()

    await submitAt(
      invoice,
      {
        amount: '1 200',
        issueDate: '2026-08-14',
        customReason: 'Chybná sazba',
        reason: 'Jiný důvod',
      },
      repository,
    )

    let [correction] = (await repository.listInvoices(2026)).filter(
      (document) => document.corrects?.id === invoice.id,
    )
    assert.ok(correction, 'the press issued no corrective document')
    assert.equal(correction.versions.length, 1, 'the corrective document was issued with no PDF')
    assert.equal(documentFileName(correction), `opravny-doklad-${correction.number}.pdf`)
  })
})

describe('a corrective document the rules refuse', () => {
  /*
   * The rule about the amount lives in the repository, and a rule left there would come back as
   * a refusal about the document's state — a dead form, with the reason and the date the person
   * typed gone with it. `9g`'s test is what the *surface* can fix, not where the rule is written.
   */
  it('keeps the act and the typed values when an amount does not parse', async () => {
    let response = await submitAt(anInvoice(), {
      amount: 'nesmysl',
      issueDate: '2026-08-14',
      customReason: 'Chybná sazba',
      reason: 'Jiný důvod',
    })
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.ok(html.includes('Částka opravy musí být kladná.'), 'the rule did not reach the screen')
    assert.match(html, /<button[^>]*type="submit"/)
    assert.ok(html.includes('Chybná sazba'), 'the reason the person typed is gone')
  })

  it('stands a missing due date under its own field when the increase is chosen', async () => {
    let response = await submitAt(anInvoice(), {
      amount: '3 500',
      direction: 'increase',
      dueDate: '',
      issueDate: '2026-08-14',
      customReason: 'Chyba v částce',
      reason: 'Jiný důvod',
    })
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.match(html, /id="credit-note-problem-dueDate"[^>]*>[^<]*Vyplňte datum splatnosti/)
    assert.match(
      html,
      /name="direction"[^>]*value="increase"[^>]*checked|checked[^>]*name="direction"[^>]*value="increase"/,
    )
  })

  it('offers 7i’s five reasons after an empty first option, and a box under them', async () => {
    let html = await (await openAt(addressOf(anInvoice()))).text()
    let options = [...html.matchAll(/<option[^>]*value="([^"]*)"[^>]*>([^<]*)</g)].map((match) => [
      match[1],
      match[2],
    ])

    assert.deepEqual(options, [
      ['', 'Vyberte důvod…'],
      ...CORRECTION_REASONS.map((reason) => [reason, reason]),
    ])
    assert.ok(html.indexOf('name="customReason"') > html.indexOf('name="reason"'))
    assert.ok(
      html.includes(
        'Vyplňuje se jen u volby Jiný důvod — pak je povinný a na doklad jde místo ní.',
      ),
    )
  })

  it('prints the typed text in place of Jiný důvod', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let invoice = anInvoice()

    await submitAt(
      invoice,
      {
        amount: '1 200',
        customReason: 'Chybná sazba',
        issueDate: '2026-08-14',
        reason: 'Jiný důvod',
      },
      repository,
    )

    let [document] = (await repository.listInvoices(2026)).filter(
      (one) => one.corrects?.id === invoice.id,
    )
    assert.deepEqual(
      document?.items.map((item) => item.description),
      ['Chybná sazba'],
    )
  })

  /* The one refusal only the form can make: the store sees a string and never the choice. */
  it('stands an empty Vlastní důvod under its box, with the choice kept', async () => {
    let response = await submitAt(anInvoice(), {
      amount: '1 200',
      customReason: '  ',
      issueDate: '2026-08-14',
      reason: 'Jiný důvod',
    })
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.match(
      html,
      /<span[^>]*id="credit-note-problem-customReason"[^>]*>Napište vlastní důvod — z volby Jiný důvod se popis položky nesloží\.</,
    )
    assert.ok(
      !html.includes('id="credit-note-hint-customReason"'),
      'the hint stayed beside the refusal',
    )
    assert.match(
      html,
      /<option[^>]*selected[^>]*value="Jiný důvod"|<option[^>]*value="Jiný důvod"[^>]*selected/,
    )
    assert.match(html, /<button[^>]*type="submit"/)
  })

  /*
   * The proof that the name survives the whole trip: `assertCorrectable` refuses an empty reason
   * deep in `app/data/invoice-transitions.ts`, and the sentence has to come back under *Důvod*
   * with the act still standing. No stub anywhere — the browser's `required` is what keeps this
   * from happening at a screen, and a POST is not a browser.
   */
  it('stands a repository rule under the control that rule names', async () => {
    let response = await submitAt(anInvoice(), {
      amount: '1 200',
      issueDate: '2026-08-14',
      reason: '',
    })
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.match(
      html,
      /<span[^>]*id="credit-note-problem-reason"[^>]*>[^<]*Vyplňte důvod opravy/,
      'the repository’s sentence did not reach the control it is about',
    )
    assert.match(html, /<button[^>]*type="submit"/)
    assert.ok(html.includes('value="2026-08-14"'), 'the date the person typed is gone')
  })

  /*
   * A refusal about the doklad rather than about a control. The act goes with it — a confirm that
   * can never succeed is the unreachable primary action refused on 20 Aug 2026, and that rule is
   * about any surface. The way out stays: a screen nobody can leave is worse than one nobody can
   * act on.
   */
  it('takes the act away when the document’s state is what refused', async () => {
    let response = await submitAt(aDraft(), {
      amount: '1 200',
      issueDate: '2026-08-14',
      customReason: 'Chybná sazba',
      reason: 'Jiný důvod',
    })
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.ok(
      html.includes('Ke konceptu nelze vystavit opravný doklad'),
      'the refusal says nothing',
    )
    assert.doesNotMatch(html, /<button[^>]*type="submit"/)
    assert.ok(html.includes('>Zrušit<'), 'the one way out is gone as well')
  })

  /*
   * *„Odmítnutí, které mluví o poli, jež plocha nemá, je pro člověka stav dokladu, i kdyby je
   * server vydal jako chybu pole."* The test is about the surface, so a name no control here
   * carries takes the banner shape whatever the rule thought it was saying.
   */
  it('falls back to the banner when the named control is not on this screen', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let refusing: InvoiceRepository = {
      ...repository,
      issueCorrection: () => {
        throw repositoryError('Odběratel nemá e‑mailovou adresu.', { field: 'email' })
      },
    }

    let response = await submitAt(
      anInvoice(),
      {
        amount: '1 200',
        issueDate: '2026-08-14',
        customReason: 'Chybná sazba',
        reason: 'Jiný důvod',
      },
      refusing,
    )
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.ok(html.includes('Odběratel nemá e‑mailovou adresu.'), 'the refusal says nothing')
    assert.ok(
      !html.includes('credit-note-problem-email'),
      'a control the screen has not was addressed',
    )
    assert.doesNotMatch(html, /<button[^>]*type="submit"/)
  })
})
