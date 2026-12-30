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

import { EDITOR_SESSION_KEY } from '../../auth/session.server.ts'
import type { StoredEditor } from '../../auth/session.server.ts'
import { createSeedState } from '../../data/fixtures.server.ts'
import { createTestRepository } from '../../data/test-repository.server.ts'
import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { repositoryError } from '../../data/invoice-repository.ts'
import { ADDRESSABLE_FIELDS } from '../../ui/invoice-questions.tsx'
import type { Invoice } from '../../domain/invoice.ts'
import { formatDate } from '../../domain/dates.ts'
import { isOutstanding, isSettled, WRITE_OFF_REASONS } from '../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import { namedAuthor } from '../../domain/person.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { MailSend } from '../../gas/mail-send.server.ts'
import { loadDocuments } from '../../middleware/documents.server.ts'
import { loadMail } from '../../middleware/mail.server.ts'
import { catchProblems } from '../../middleware/problems.server.tsx'
import { loadRepository } from '../../middleware/repository.server.ts'
import { loadTheme } from '../../middleware/theme.server.ts'
import { takeToasts } from '../../middleware/toasts.server.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'
import controller from './controller.tsx'
import {
  loadTestEditor,
  onlyPerson,
  renderPages,
  testThemeCookie,
} from '../../test-middleware.server.ts'

/**
 * The six questions at the six act addresses, driven through the real routes.
 *
 * `10a` (90 Adresy a routování): *„táž cesta odpověď přijme (`POST`) i otázku vykreslí (`GET`)."*
 * What no component test can see is that the pair share one path — a `GET` reaching the act
 * itself, or answering with something that is not the question, is a failure only the router
 * can report.
 *
 * The other half is what the answer is **not**. *„Na stránce se tiskne obsah karty, ne karta"*:
 * no floating plane, no `role="dialog"`, and therefore no shell switched off behind it. Drawn
 * with the card's own components, that is exactly the mistake that would render and pass a
 * typecheck.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

const SIGN_IN_PROBE = '/__seed-session'

/** No question touches either, and the controller's context is typed as having both. */
const PDF = {} as InvoicePdf

/**
 * The act, and the word its confirm carries — which is also the last crumb.
 *
 * Spelled out rather than read back off `questionFor`, because a test that asks the code for
 * the answer it is checking proves only that the code is consistent with itself. These are the
 * words the design drew, and the trail *Faktury vydané / 20260014 / Stornovat* is the one `10a`
 * writes out.
 */
const QUESTIONS = [
  ['cancel', 'Stornovat'],
  ['discard', 'Smazat'],
  ['mark-paid', 'Označit zaplacenou'],
  /* `refund` and not `return`: two directions of one Czech word, and the act's own path is
     what `10a` names it after (`7m · Opravný doklad`). */
  ['refund', 'Označit vrácení'],
  ['return', 'Vrátit k opravě'],
  ['write-off', 'Odepsat'],
] as const

async function testRouter(given?: InvoiceRepository) {
  let repository = given ?? (await createTestRepository())
  let router = createRouter<AppContext>({
    middleware: [
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
      loadTestEditor(onlyPerson(EDITOR)),
      loadRepository(repository),
      loadDocuments(PDF),
      loadMail({} as MailSend),
      catchProblems(),
      takeToasts(),
      loadTheme(testThemeCookie),
    ],
  })

  router.get(SIGN_IN_PROBE, (context) => {
    context.get(Session)?.set(EDITOR_SESSION_KEY, {
      displayName: EDITOR.displayName,
      email: EDITOR.email,
    } satisfies StoredEditor)

    return new Response(null, { status: 204 })
  })

  router.map(routes.invoices, controller)

  return router
}

async function browserWithSession(router: Awaited<ReturnType<typeof testRouter>>) {
  let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
  let setCookie = seeded.headers.get('Set-Cookie')
  assert.ok(setCookie, 'the probe route stored no session')

  return setCookie.slice(0, setCookie.indexOf(';'))
}

/**
 * The fixtures' issued invoice, which every one of the six can be asked about — unsettled, because
 * a settled one's storno asks a different question.
 */
function anInvoice(): Invoice {
  let issued = createSeedState().invoices.find(
    (invoice) => invoice.number !== null && !isSettled(invoice),
  )
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return issued
}

async function askAt(path: string): Promise<Response> {
  let router = await testRouter()
  let cookie = await browserWithSession(router)

  return await router.fetch(new Request(`http://localhost${path}`, { headers: { cookie } }))
}

/**
 * Answers the act at its address, the way the card's form does — with the marker on it.
 *
 * The token is read off the question the same request would have opened, because that is where
 * the form the browser submits gets it: a POST without one is a `403` and says nothing about
 * the act. `postTo` is for the word at the foot of a card, which posts that form elsewhere.
 */
async function answerAt(
  path: string,
  fields: Record<string, string>,
  repository?: InvoiceRepository,
  postTo = path,
): Promise<Response> {
  let router = repository === undefined ? await testRouter() : await testRouter(repository)
  let cookie = await browserWithSession(router)

  let asked = await router.fetch(new Request(`http://localhost${path}`, { headers: { cookie } }))
  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(await asked.text())
  assert.ok(token, 'the question rendered no CSRF token')

  let body = new URLSearchParams({ ...fields, _csrf: token[1]! })

  return await router.fetch(
    new Request(`http://localhost${postTo}`, {
      body,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie },
      method: 'POST',
    }),
  )
}

/** The fixtures' draft, which the six refuse in different ways. */
/** One the write-off rules would let through, so a refusal is about the reason and nothing else. */
function anOpenInvoice(): Invoice {
  let open = createSeedState().invoices.find(
    (invoice) => invoice.number !== null && isOutstanding(invoice),
  )
  assert.ok(open, 'the fixtures no longer contain an invoice still owed')

  return open
}

function aDraft(): Invoice {
  let draft = createSeedState().invoices.find((invoice) => invoice.number === null)
  assert.ok(draft, 'the fixtures no longer contain a draft')

  return draft
}

/** The act's address, which is the one thing the six differ in. */
function addressOf(invoice: Invoice, action: string): string {
  return `${routes.invoices.detail.href({ id: invoice.id })}/${action}`
}

/**
 * Where a question in `ADDRESSABLE_FIELDS` is asked. Every act's is its name under the invoice,
 * except the card that edits a payment: that one is at the payment's own address, so it needs an
 * invoice that has one.
 */
function questionAddress(action: string): string {
  if (action !== 'edit-payment') return addressOf(anInvoice(), action)

  let paid = createSeedState().invoices.find((invoice) => invoice.payments.length > 0)
  let [payment] = paid?.payments ?? []
  assert.ok(paid !== undefined && payment !== undefined, 'the fixtures no longer hold a payment')

  return routes.invoices.askEditPayment.href({ id: paid.id, paymentId: payment.id })
}

describe('an act asked at its own address', () => {
  for (let [action, confirmLabel] of QUESTIONS) {
    it(`answers ${action} with the question, posting back to that same path`, async () => {
      let invoice = anInvoice()
      let address = addressOf(invoice, action)

      let response = await askAt(address)
      let html = await response.text()

      assert.equal(response.status, 200)
      assert.ok(html.includes(`>${confirmLabel}<`), 'the confirm the design drew is missing')
      assert.ok(
        html.includes(`<form action="${address}"`),
        'the answer posts somewhere other than the address it was asked at',
      )
    })
  }

  /*
   * The trail `10a` draws — *Faktury vydané / 20260014 / Stornovat* — and the doklad in the
   * middle of it is also where refusal goes, so the two say the same thing. A crumb is a link
   * and the last one is not, which is what makes the act read as where the reader is.
   */
  it('stands the act under the list and the doklad it belongs to', async () => {
    let invoice = anInvoice()

    let html = await (await askAt(addressOf(invoice, 'cancel'))).text()

    assert.ok(html.includes('Faktury vydané'), 'the section is missing from the trail')
    assert.ok(
      html.includes(`href="${routes.invoices.detail.href({ id: invoice.id })}"`),
      'nothing on the page leads back to the doklad',
    )
    assert.ok(html.includes(invoice.number ?? ''), 'the document the act is about is not named')
  })

  /*
   * *„Na stránce se tiskne obsah karty, ne karta … Rámeček ani stín tam nejdou."* A plane over
   * the screen needs a screen to be over, and there is none here: the address **is** the
   * question. Both halves are checked, because `Layout` switches the shell off for exactly as
   * long as it holds a dialog — a card drawn here would take the page's keyboard with it.
   */
  for (let [action] of QUESTIONS) {
    it(`draws ${action} as a page and not as a card`, async () => {
      let html = await (await askAt(addressOf(anInvoice(), action))).text()

      assert.ok(html.includes('<main'), 'the question did not arrive as a page')
      assert.ok(!html.includes('role="dialog"'), 'the page drew the card instead of its content')
      assert.ok(!html.includes('<div inert'), 'a page with no card over it went inert')
    })
  }

  it('has no question to draw about a document that does not exist', async () => {
    let response = await askAt('/invoices/issued/nic-takoveho/cancel')

    assert.equal(response.status, 404)
  })
})

/**
 * The same address, asked for as the card rather than as a page.
 *
 * `10a` (90 Adresy a routování) refuses the card an address of its own — *„karta nepřidává nic,
 * protože není adresa"* — so the two surfaces share one path and the marker on the fetch says
 * which one is wanted. What must not happen is the page: a whole `Layout` inside the card would
 * draw a second document within the first, and it would render and typecheck perfectly.
 */
/**
 * The key that makes a second press of one drawing a repeat rather than a second act.
 *
 * It is minted where the question is drawn, so both surfaces get one without either of them
 * knowing about it — which is the whole reason it is checked here, at the address they share,
 * rather than against a component.
 */
describe('the key a confirmation carries', () => {
  let keyIn = (html: string) => /name="actKey"[^>]*value="([^"]+)"/.exec(html)?.[1] ?? null

  it('travels as a hidden field on the page and on the card alike', async () => {
    let address = addressOf(anInvoice(), 'mark-paid')

    let onPage = keyIn(await (await askAt(address)).text())
    let onCard = keyIn(await (await askAt(`${address}?card`)).text())

    assert.ok(onPage, 'the page drew no key, so its confirm cannot be recognised again')
    assert.ok(onCard, 'the card drew no key')
  })

  /* Two openings are two acts — somebody paying the same instalment twice on the same day is
     doing it on purpose — so the key belongs to the drawing and not to the invoice. */
  it('is a fresh one every time the question is drawn', async () => {
    let address = addressOf(anInvoice(), 'mark-paid')

    let first = keyIn(await (await askAt(address)).text())
    let second = keyIn(await (await askAt(address)).text())

    assert.notEqual(first, second, 'two drawings of the question shared one key')
  })

  /* A question the state has killed has no confirm, so `QuestionForm` draws no form at all —
     and a key outside a form would be a press nobody can make. */
  it('is gone from a question the state refused', async () => {
    let html = await (await answerAt(`${addressOf(aDraft(), 'cancel')}?card`, {})).text()

    assert.doesNotMatch(html, /name="actKey"/)
  })
})

describe('an act asked for as the card', () => {
  it('answers with the question and none of the page around it', async () => {
    let invoice = anInvoice()
    let address = addressOf(invoice, 'cancel')

    let html = await (await askAt(`${address}?card`)).text()

    assert.ok(html.includes('Stornovat'), 'the confirm the design drew is missing')
    assert.ok(!html.includes('<main'), 'the card came back wrapped in a page')
    assert.ok(!html.includes('Faktury vydané'), "the card carries the page's trail")
  })

  /* The way out goes nowhere on this surface: the island closes the card and the screen
     underneath was never left. A link here would navigate for anyone whose script had not
     loaded yet, off the very screen the act was chosen on. */
  it('draws the way out as a button rather than a link', async () => {
    let html = await (await askAt(`${addressOf(anInvoice(), 'cancel')}?card`)).text()

    assert.match(html, /<button[^>]*data-close/)
    assert.doesNotMatch(html, /<a[^>]*data-close/)
  })

  it('posts in card shape, so that a refusal comes back as the card', async () => {
    let address = addressOf(anInvoice(), 'cancel')
    let html = await (await askAt(`${address}?card`)).text()

    assert.ok(html.includes(`<form action="${address}?card"`), 'the confirmation posts elsewhere')
  })
})

/**
 * What a refused act gives back.
 *
 * `9g`, since 2 Sep 2026: *„odmítnutí se kreslí uvnitř karty"*. The card has no history entry to
 * walk back out of, so a whole page of apology would take the date, the amount and the note with
 * it — which is the one thing this issue must not introduce.
 */
describe('an act the rules refuse', () => {
  it('comes back as the question, with the sentence over it', async () => {
    let draft = aDraft()

    let response = await answerAt(`${addressOf(draft, 'cancel')}?card`, {})
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.ok(html.includes('Koncept se nestornuje'), 'the refusal does not say what it refused')
    assert.ok(html.includes('Stornovat koncept?'), 'the question the refusal stands over is gone')
  })

  /*
   * `9g`, *Potvrzení bez odpovědi*, since 11 Sep 2026: in the card the banner is drawn by the
   * region the island holds in the `<dialog>`, because this card replaces the last one whole and
   * a live region built together with its text is announced unreliably. So what the card sends
   * is the sentence, not the box — and the island is what puts it where it is read.
   */
  it('hands the sentence to the card’s region instead of drawing it', async () => {
    let html = await (await answerAt(`${addressOf(aDraft(), 'cancel')}?card`, {})).text()

    assert.match(html, /<span[^>]*data-problem[^>]*hidden[^>]*>Koncept se nestornuje/)
  })

  /* *„U banneru ze stavu odchází potvrzovací tlačítko"* — the question is dead, and a confirm
     that can never succeed is the unreachable primary action refused on 20 Aug. */
  it('takes the confirm away when the document’s state is what refused', async () => {
    let html = await (await answerAt(`${addressOf(aDraft(), 'cancel')}?card`, {})).text()

    assert.ok(html.includes('Zavřít'), 'the one way out is not offered')
    assert.doesNotMatch(html, /<button[^>]*type="submit"/)
  })

  /* A refusal a field can fix keeps both buttons, because trying again is the point — and it
     keeps what was typed, because the card is where the person still is. */
  it('keeps the pair of buttons and the typed values when a field is what refused', async () => {
    let invoice = anInvoice()

    let response = await answerAt(`${addressOf(invoice, 'mark-paid')}?card`, {
      amount: 'nesmysl',
      amountChoice: 'other',
      paidOn: '2026-08-14',
    })
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.ok(html.includes('Zadejte částku platby'), 'the sentence about the field is missing')
    assert.match(html, /<button[^>]*type="submit"/)
    assert.ok(html.includes('value="2026-08-14"'), 'the date the person typed is gone')
    assert.ok(html.includes('value="nesmysl"'), 'the amount the person typed is gone')
  })

  /*
   * `9g`, card 4, row *U pole*: *„Věta stojí pod prvkem, zarovnaná s ním."* Where it stands is
   * the whole of this issue, so it is checked as markup rather than as a substring anywhere on
   * the page — the banner would satisfy that and is the shape being moved away from.
   */
  it('stands the sentence under the control the refusal names, and marks it', async () => {
    let html = await (
      await answerAt(`${addressOf(anInvoice(), 'mark-paid')}?card`, {
        amountChoice: 'other',
        paidOn: '2026-08-14',
      })
    ).text()

    let described = /<input[^>]*name="amount"[^>]*>/.exec(html)
    assert.ok(described, 'the box the refusal is about is not in the answer')
    assert.match(described[0], /aria-invalid="true"/)
    assert.match(described[0], /aria-describedby="question-problem-amount"/)
    /* What carries *„fokus jde na to pole"* on the question's own page, where no script runs
       to move it. In the card the island does it, which only a browser can see. */
    assert.match(described[0], /autofocus/)

    assert.match(
      html,
      /<span[^>]*id="question-problem-amount"[^>]*>[^<]*Zadejte částku platby/,
      'the sentence does not stand in the element the box points at',
    )
  })

  /*
   * `9g`'s third parking for a fakt o důsledku — *„ve vlastním sloupci vedle úzkého pole"* —
   * and with it the one thing about it no other check can see: what is **not** in the field's
   * accessible name. The sentence would render, look right and typecheck just as happily from
   * inside the `<label>`, where it would be read out at every pass over the field and again at
   * every correction.
   */
  it('stands the write-off date’s fact beside it, and out of its name', async () => {
    let html = await (await askAt(`${addressOf(anInvoice(), 'write-off')}?card`)).text()

    let dated = /<input[^>]*name="writtenOffOn"[^>]*>/.exec(html)
    assert.ok(dated, 'the card draws no date to write the odpis on')
    assert.match(dated[0], /aria-describedby="question-fact-writtenOffOn"/)

    assert.match(
      html,
      /<p[^>]*id="question-fact-writtenOffOn"[^>]*>\s*Určuje rok uvedený u odpisu\.\s*<\/p>/,
      'the sentence 7e draws is not in the element the field points at',
    )

    let label = /<label[^>]*for="dialog-write-off-date"[^>]*>([\s\S]*?)<\/label>/.exec(html)
    assert.ok(label, 'the date carries no label')
    assert.equal(label[1]!.trim(), 'Datum odpisu')
  })

  /* `7g`'s two rows, with the same check on names as the write-off date above: the sentence
     is what the control points at, never part of what it is called. */
  it('stands the payment’s two facts beside their controls, and out of their names', async () => {
    let html = await (await askAt(`${addressOf(anInvoice(), 'mark-paid')}?card`)).text()

    let dated = /<input[^>]*name="paidOn"[^>]*>/.exec(html)
    assert.ok(dated, 'the card draws no date for the payment')
    assert.match(dated[0], /aria-describedby="question-fact-paidOn"/)
    assert.match(
      html,
      /<p[^>]*id="question-fact-paidOn"[^>]*>\s*Určuje měsíc, ve kterém se platba počítá jako zaplacená\.\s*<\/p>/,
    )
    let dateLabel = /<label[^>]*for="dialog-paid-on"[^>]*>([\s\S]*?)<\/label>/.exec(html)
    assert.equal(dateLabel?.[1]!.trim(), 'Datum platby')

    let method = /<select[^>]*name="paymentMethod"[^>]*>/.exec(html)
    assert.ok(method, 'the method is not a select, as 7g draws it')
    assert.match(method[0], /aria-describedby="question-fact-paymentMethod"/)
    let fact = /<p[^>]*id="question-fact-paymentMethod"[^>]*>([\s\S]*?)<\/p>/.exec(html)
    assert.ok(fact, 'the sentence 7g draws beside the method is not in the element it points at')
    assert.equal(
      fact[1]!
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
      'Když zapíšete méně, doklad dostane stav Částečně a zbytek zůstane v nezaplacených. Víc než k úhradě je Přeplaceno.',
    )
    let methodLabel = /<label[^>]*for="dialog-payment-method"[^>]*>([\s\S]*?)<\/label>/.exec(html)
    assert.equal(methodLabel?.[1]!.trim(), 'Způsob platby')

    assert.equal(html.split('Částečně').length, 2, 'the sentence is still in the card’s body too')
  })

  it('names the invoice a payment is of, as 7g writes it', async () => {
    let invoice = anInvoice()
    let html = await (await askAt(`${addressOf(invoice, 'mark-paid')}?card`)).text()

    assert.ok(html.includes(`platbu faktury ${invoice.number}`), 'the title lost the genitive')
    assert.ok(!html.includes('platbu fakturu'))
  })

  /* `7g`: the doklad's note is *Interní poznámka*, and a second one per payment had no reader. */
  it('asks for no note with the payment', async () => {
    let html = await (await askAt(`${addressOf(anInvoice(), 'mark-paid')}?card`)).text()

    assert.doesNotMatch(html, /name="note"/)
  })

  it('offers 7e’s reasons after an empty first option, with the box and its hint under them', async () => {
    let html = await (await askAt(`${addressOf(anInvoice(), 'write-off')}?card`)).text()

    let select = /<select[^>]*name="reason"[^>]*>([\s\S]*?)<\/select>/.exec(html)
    assert.ok(select, 'the reason is not a select, as 7e draws it')
    assert.deepEqual(
      [...select[1]!.matchAll(/<option[^>]*value="([^"]*)"[^>]*>([^<]*)</g)].map((match) => [
        match[1],
        match[2],
      ]),
      [['', 'Vyberte důvod…'], ...WRITE_OFF_REASONS.map((reason) => [reason, reason])],
    )

    let box = /<input[^>]*name="customReason"[^>]*>/.exec(html)
    assert.ok(box, 'the card draws no box for Jiný důvod')
    assert.ok(html.indexOf(box[0]) > html.indexOf(select[0]), 'the box stands above the choice')
    assert.match(box[0], /aria-describedby="question-hint-customReason"/)
    assert.match(
      html,
      /<span[^>]*id="question-hint-customReason"[^>]*>Vyplňuje se jen u volby Jiný důvod — pak je povinný a do historie jde místo ní\.</,
    )
  })

  /* The one refusal only the form can make: the store sees a string and never the choice. */
  it('stands an empty Vlastní důvod under its box, in place of the hint, with the choice kept', async () => {
    let response = await answerAt(`${addressOf(anOpenInvoice(), 'write-off')}?card`, {
      customReason: '',
      reason: 'Jiný důvod',
      writtenOffOn: '2026-08-14',
    })
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.match(
      html,
      /<span[^>]*id="question-problem-customReason"[^>]*>Napište vlastní důvod — z volby Jiný důvod se věta nesloží\.</,
    )
    assert.doesNotMatch(html, /id="question-hint-customReason"/)
    assert.match(html, /<option[^>]*selected[^>]*value="Jiný důvod"/)
    assert.match(html, /<button[^>]*type="submit"/)
  })

  it('stands a missing reason under the choice, with the typed box kept', async () => {
    let response = await answerAt(`${addressOf(anOpenInvoice(), 'write-off')}?card`, {
      customReason: 'škola zanikla',
      reason: '',
      writtenOffOn: '2026-08-14',
    })
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.match(
      html,
      /<span[^>]*id="question-problem-reason"[^>]*>Vyplňte důvod odpisu — jde do historie dokladu\.</,
    )
    assert.ok(html.includes('value="škola zanikla"'), 'the box the person typed in is empty')
  })

  it('leaves the payment date’s fact standing when the date is refused', async () => {
    let response = await answerAt(`${addressOf(anInvoice(), 'mark-paid')}?card`, {
      amountChoice: 'full',
      paidOn: 'nesmysl',
      paymentMethod: 'cash',
    })
    let html = await response.text()

    assert.equal(response.status, 422)

    let dated = /<input[^>]*name="paidOn"[^>]*>/.exec(html)
    assert.ok(dated, 'the card came back without the date it refused')
    assert.match(dated[0], /aria-describedby="question-problem-paidOn question-fact-paidOn"/)
    assert.ok(
      html.includes('Určuje měsíc, ve kterém se platba počítá jako zaplacená.'),
      'the refusal took the fact with it',
    )
    assert.match(
      html,
      /<option[^>]*selected[^>]*value="cash"|<option[^>]*value="cash"[^>]*selected/,
      'the method the person chose is gone',
    )
  })

  /*
   * A fact is not the hint, so a refusal does not take its place — `9g`: *„nezčervená, nezmizí
   * a nehlásí se."* The description gains the sentence rather than swapping for it, which is
   * what keeps the reason the field is being filled carefully readable at the one moment
   * somebody is correcting it.
   */
  it('leaves the write-off date’s fact standing when the date is refused', async () => {
    let response = await answerAt(`${addressOf(anInvoice(), 'write-off')}?card`, {
      reason: 'Odběratel v likvidaci',
      writtenOffOn: 'nesmysl',
    })
    let html = await response.text()

    assert.equal(response.status, 422)

    let dated = /<input[^>]*name="writtenOffOn"[^>]*>/.exec(html)
    assert.ok(dated, 'the card came back without the date it refused')
    assert.match(
      dated[0],
      /aria-describedby="question-problem-writtenOffOn question-fact-writtenOffOn"/,
    )
    assert.match(dated[0], /aria-invalid="true"/)
    assert.match(dated[0], /autofocus/)

    assert.match(
      html,
      /<span[^>]*id="question-problem-writtenOffOn"[^>]*>[^<]*Vyplňte datum odpisu ve tvaru dd\.mm\.rrrr\./,
      'the sentence about the date did not reach the control it is about',
    )
    assert.ok(html.includes('Určuje rok uvedený u odpisu.'), 'the refusal took the fact with it')
  })

  /*
   * *„Odmítnutí, které mluví o poli, jež karta nemá, je pro člověka v kartě stav dokladu, i
   * kdyby je server vydal jako chybu pole."* The test is about the card, so a name no control
   * on it carries takes the banner shape whatever the rule thought it was saying.
   */
  it('falls back to the banner when the named control is not on this card', async () => {
    let repository = await createTestRepository()
    let refusing: InvoiceRepository = {
      ...repository,
      writeOff: () => {
        throw repositoryError('Odběratel nemá e‑mailovou adresu.', { field: 'email' })
      },
    }

    let response = await answerAt(
      `${addressOf(anInvoice(), 'write-off')}?card`,
      { reason: 'Nedobytná', writtenOffOn: '2026-08-14' },
      refusing,
    )
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.ok(html.includes('Odběratel nemá e‑mailovou adresu.'), 'the refusal says nothing')
    assert.ok(!html.includes('question-problem-email'), 'a control the card has not was addressed')
    assert.ok(html.includes('Zavřít'), 'the one way out is not offered')
    assert.doesNotMatch(html, /<button[^>]*type="submit"/)
  })
})

/**
 * The list the card is asked about, held against the card itself.
 *
 * `ADDRESSABLE_FIELDS` is a second place the control names are written, and the first is the
 * markup a few hundred lines above it. Nothing in the type system pairs them: rename a control
 * and the refusal about it quietly becomes the document's state — a banner where a sentence
 * belongs, which is exactly the shape this issue moved away from.
 *
 * One direction only. A control that is not on the list is allowed and there are three of them:
 * the two radio groups, which have no single control for a sentence to stand under.
 */
/**
 * Every pairing in a question, held against the document it is drawn in.
 *
 * `aria-describedby` pointing at nothing typechecks, renders and looks right — it is the one
 * mistake in this file that no other check can see. It already happened once: the sentence about
 * a control and the standing fact about it are wired by the same helper, and *Důvod odpisu* has
 * only the first, so the pairing named an element that card never draws.
 *
 * Both states, because a refusal is when the second id appears.
 */
describe('what a question’s controls point at', () => {
  for (let action of Object.keys(ADDRESSABLE_FIELDS)) {
    it(`exists in the document ${action} draws`, async () => {
      let asked = await (await askAt(`${questionAddress(action)}?card`)).text()
      let refused = await (
        await answerAt(`${questionAddress(action)}?card`, { amount: 'nesmysl' })
      ).text()

      for (let html of [asked, refused]) {
        let ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]))

        for (let match of html.matchAll(/aria-describedby="([^"]+)"/g)) {
          for (let named of match[1]!.split(' ')) {
            assert.ok(ids.has(named), `aria-describedby="${named}" names nothing in ${action}`)
          }
        }
      }
    })
  }
})

describe('the controls a refusal may be addressed to', () => {
  for (let [action, fields] of Object.entries(ADDRESSABLE_FIELDS)) {
    it(`are all drawn by ${action}`, async () => {
      let html = await (await askAt(`${questionAddress(action)}?card`)).text()

      let drawn = [...html.matchAll(/<(?:input|select)[^>]*\bname="([^"]+)"/g)].map(
        (match) => match[1],
      )
      assert.deepEqual(
        fields.filter((field) => !drawn.includes(field)),
        [],
      )
    })
  }
})

/*
 * `7g` in its edit mode, at the payment's own address (`10a`, *Platba je předmět*), and the word
 * at its foot that takes the one payment back.
 */
describe('one payment’s card', () => {
  /** An issued invoice from the fixtures, paid in two instalments — 500 by transfer, then cash. */
  async function paidInTwo() {
    let seed = createSeedState()
    let repository = await createTestRepository(seed)
    let invoice = seed.invoices.find(
      (candidate) =>
        candidate.number !== null &&
        candidate.status !== 'cancelled' &&
        candidate.payments.length === 0 &&
        candidate.corrects === null,
    )
    assert.ok(invoice, 'the fixtures no longer hold an unpaid issued invoice')
    await repository.recordPayment(
      invoice.id,
      { actKey: null, amount: 50000, method: 'bank', on: Temporal.PlainDate.from('2026-07-20') },
      namedAuthor('Marek Vzorový'),
    )
    let paid = await repository.recordPayment(
      invoice.id,
      { actKey: null, amount: 20000, method: 'cash', on: Temporal.PlainDate.from('2026-07-28') },
      namedAuthor('Marek Vzorový'),
    )
    let [first, second] = paid.payments
    assert.ok(first !== undefined && second !== undefined)

    let edit = (paymentId: string) =>
      routes.invoices.askEditPayment.href({ id: invoice.id, paymentId })
    let remove = (paymentId: string) =>
      routes.invoices.removePayment.href({ id: invoice.id, paymentId })

    return { edit, first, invoice: paid, remove, repository, second }
  }

  async function askWith(repository: InvoiceRepository, path: string): Promise<Response> {
    let router = await testRouter(repository)
    let cookie = await browserWithSession(router)

    return await router.fetch(new Request(`http://localhost${path}`, { headers: { cookie } }))
  }

  it('asks about that payment, filled in from it', async () => {
    let { edit, invoice, repository, second } = await paidInTwo()
    let html = await (await askWith(repository, edit(second.id))).text()
    let others = invoice.total - 50000

    assert.ok(html.includes(`Upravit platbu faktury ${invoice.number}`), 'the title says Zapsat')
    assert.ok(html.includes('Bez téhle platby zbývá'), 'what is owed counts the payment itself')
    assert.ok(html.includes('>Uložit platbu<'), 'the confirm still says Označit zaplacenou')
    assert.ok(html.includes('value="2026-07-28"'), 'the date is not the payment’s')
    assert.match(
      html,
      /<option[^>]*selected[^>]*value="cash"|<option[^>]*value="cash"[^>]*selected/,
    )
    assert.ok(
      html.includes(formatAmountWithCurrency(others)),
      'Celá částka does not offer what is owed without this payment',
    )
    assert.match(html, /<form action="[^"]*\/payments\/\w+\/edit"/)
    assert.match(html, /<button[^>]*formaction="[^"]*\/payments\/\w+\/remove"[^>]*>Odebrat platbu</)
  })

  it('has no page for a payment the invoice does not have', async () => {
    let { edit, repository } = await paidInTwo()

    assert.equal((await askWith(repository, edit('p999'))).status, 404)
  })

  it('rewrites that payment and leaves the other one alone', async () => {
    let { edit, first, invoice, repository, second } = await paidInTwo()

    let response = await answerAt(
      edit(second.id),
      { amount: '150', amountChoice: 'other', paidOn: '2026-06-18', paymentMethod: 'bank' },
      repository,
    )

    assert.equal(response.status, 303)
    let stored = await repository.getInvoice(invoice.id)
    assert.deepEqual(stored?.payments[0], first)
    assert.equal(stored?.payments[1]?.amount, 15000)
    assert.equal(stored?.payments[1]?.on.toString(), '2026-06-18')
    assert.equal(stored?.payments[1]?.method, 'bank')
  })

  it('comes back with the sentence under the date when the date is not one', async () => {
    let { edit, repository, second } = await paidInTwo()

    let response = await answerAt(`${edit(second.id)}?card`, { paidOn: 'včera' }, repository)
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.ok(html.includes('Upravit platbu faktury'), 'the refusal lost the payment’s card')
    assert.match(html, /<span[^>]*id="question-problem-paidOn"[^>]*>[^<]*Vyplňte datum úhrady/)
  })

  it('takes one payment back from the foot of the card, and a second press is done too', async () => {
    let { edit, first, invoice, remove, repository, second } = await paidInTwo()

    let removed = await answerAt(edit(second.id), {}, repository, remove(second.id))
    assert.equal(removed.status, 303)
    assert.deepEqual((await repository.getInvoice(invoice.id))?.payments, [first])

    let again = await answerAt(edit(first.id), {}, repository, remove(second.id))
    assert.equal(again.status, 303, 'a press whose answer was lost is refused the second time')
    assert.deepEqual((await repository.getInvoice(invoice.id))?.payments, [first])
  })
})

/*
 * `9h`, *Zaplacenou fakturu nelze stornovat rovnou*: on a settled invoice the storno's address asks
 * a different question — why it cannot go through, and the one step after which it can.
 */
describe('a storno the payments stand in the way of', () => {
  async function anUnpaidInvoice() {
    let seed = createSeedState()
    let repository = await createTestRepository(seed)
    let invoice = seed.invoices.find(
      (candidate) =>
        candidate.number !== null &&
        candidate.status !== 'cancelled' &&
        candidate.payments.length === 0 &&
        candidate.corrects === null &&
        candidate.total > 0,
    )
    assert.ok(invoice, 'the fixtures no longer hold an unpaid issued invoice')

    return { invoice, repository }
  }

  /** An issued invoice from the fixtures, settled by the payments given, each dated 24 July. */
  async function settledBy(...amounts: ((total: number) => number)[]) {
    let { invoice, repository } = await anUnpaidInvoice()

    let paid = invoice
    for (let amount of amounts) {
      paid = await repository.recordPayment(
        invoice.id,
        {
          actKey: null,
          amount: amount(invoice.total),
          method: 'bank',
          on: Temporal.PlainDate.from('2026-07-24'),
        },
        namedAuthor('Marek Vzorový'),
      )
    }
    assert.ok(isSettled(paid), 'the payments did not settle the invoice')

    return { invoice: paid, repository }
  }

  async function askWith(repository: InvoiceRepository, path: string): Promise<Response> {
    let router = await testRouter(repository)
    let cookie = await browserWithSession(router)

    return await router.fetch(new Request(`http://localhost${path}`, { headers: { cookie } }))
  }

  it('says why and offers taking the payments back instead of the storno', async () => {
    let { invoice, repository } = await settledBy((total) => total)
    let html = await (await askWith(repository, `${addressOf(invoice, 'cancel')}?card`)).text()

    assert.ok(html.includes(`Faktura ${invoice.number} je zaplacená`), 'the title asks the storno')
    assert.ok(html.includes('>Vrátit mezi nezaplacené<'), 'the one step to the storno is missing')
    assert.ok(!html.includes('>Stornovat<'), 'the card still offers the storno that cannot pass')
    assert.ok(
      html.includes(`<form action="${routes.invoices.markUnpaid.href({ id: invoice.id })}?card"`),
      'the confirm does not take the payments back',
    )
    assert.ok(html.includes('Vystavit opravný doklad'), 'the other way is not named')
  })

  /* The page stands at the storno's address, so its trail ends in the storno — not in the word on
     the confirm, which is another act. */
  it('ends the page’s trail in the act its address names', async () => {
    let { invoice, repository } = await settledBy((total) => total)
    let html = await (await askWith(repository, addressOf(invoice, 'cancel'))).text()

    assert.match(html, /<\/span>Stornovat<\/li><\/ol>/, 'the trail ends in the confirm’s word')
  })

  /* `Přeplaceno` says nothing about how many payments made it: one over the total is still one. */
  it('names a single payment over the total in the singular, with its date', async () => {
    let { invoice, repository } = await settledBy((total) => total + 60000)
    let [only] = invoice.payments
    assert.ok(only !== undefined)
    let html = await (await askWith(repository, `${addressOf(invoice, 'cancel')}?card`)).text()

    assert.ok(
      html.includes(`U faktury je zapsaná platba ${formatAmountWithCurrency(only.amount)} přijatá`),
      'one payment is spoken of as several',
    )
    assert.ok(html.includes(formatDate(only.on)), 'the day the money came is missing')
    assert.ok(html.includes('Storno by ji nechalo'))
  })

  it('names two payments by their total, with no date', async () => {
    let { invoice, repository } = await settledBy(
      () => 50000,
      (total) => total - 50000,
    )
    let html = await (await askWith(repository, `${addressOf(invoice, 'cancel')}?card`)).text()

    assert.ok(
      html.includes(
        `U faktury jsou zapsané platby v celkové výši ${formatAmountWithCurrency(invoice.total)}.`,
      ),
      'two payments are not named by their total',
    )
    assert.ok(html.includes('Storno by je nechalo'))
    assert.ok(html.includes('všechny platby odeberou'))
    assert.ok(!html.includes(formatDate(Temporal.PlainDate.from('2026-07-24'))), 'a date stands in')
  })

  it('takes the payments back where the act was chosen, and a second press is done too', async () => {
    let { invoice, repository } = await settledBy((total) => total)
    let list = `${routes.invoices.index.href()}?year=2026`
    let back = routes.invoices.markUnpaid.href({ id: invoice.id })

    let answered = await answerAt(addressOf(invoice, 'cancel'), { from: list }, repository, back)
    assert.equal(answered.status, 303)
    assert.equal(answered.headers.get('Location'), list, 'the answer left the screen it came from')
    assert.deepEqual((await repository.getInvoice(invoice.id))?.payments, [])

    let again = await answerAt(addressOf(invoice, 'cancel'), { from: list }, repository, back)
    assert.equal(again.status, 303, 'a press whose answer was lost is refused the second time')
  })

  /* A storno pressed on a card drawn before the money was recorded is answered with the card a
     settled invoice asks, its way forward still pressable. */
  it('answers a storno posted anyway with the settled card, not a dead one', async () => {
    let { invoice, repository } = await settledBy((total) => total)
    let router = await testRouter(repository)
    let cookie = await browserWithSession(router)
    let address = `${addressOf(invoice, 'cancel')}?card`

    let asked = await router.fetch(
      new Request(`http://localhost${address}`, { headers: { cookie } }),
    )
    let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(await asked.text())
    assert.ok(token)

    let response = await router.fetch(
      new Request(`http://localhost${address}`, {
        body: new URLSearchParams({ _csrf: token[1]! }),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie },
        method: 'POST',
      }),
    )
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.ok(html.includes(`Faktura ${invoice.number} je zaplacená`))
    assert.ok(html.includes('>Vrátit mezi nezaplacené<'), 'the way forward was taken away')
    assert.equal((await repository.getInvoice(invoice.id))?.status, invoice.status)
  })

  /* A corrective document that raises the invoice is a receivable and settles the same way, but
     it is not a faktura, and a further correction is issued from the invoice rather than from it. */
  it('names a settled corrective document as one, and sends nobody to a correction of it', async () => {
    let { invoice, repository } = await anUnpaidInvoice()
    let increase = await repository.issueCorrection(
      invoice.id,
      {
        actKey: null,
        change: 50000,
        dueDate: Temporal.PlainDate.from('2026-08-14'),
        issueDate: Temporal.PlainDate.from('2026-07-24'),
        reason: 'Doplnění práce navíc',
      },
      { displayName: EDITOR.displayName, id: 'a1' },
    )
    let paid = await repository.recordPayment(
      increase.id,
      { actKey: null, amount: 50000, method: 'bank', on: Temporal.PlainDate.from('2026-07-28') },
      namedAuthor('Marek Vzorový'),
    )
    assert.ok(isSettled(paid), 'the payment did not settle the corrective document')
    let html = await (await askWith(repository, `${addressOf(paid, 'cancel')}?card`)).text()

    assert.ok(html.includes(`Opravný doklad ${paid.number} nelze stornovat`), 'called a faktura')
    assert.ok(html.includes('U tohoto opravného dokladu je zapsaná platba 500'))
    assert.ok(html.includes('zapíše odebranou částku do historie'))
    assert.ok(html.includes('>Vrátit mezi nezaplacené<'))
    assert.ok(!html.includes('Vystavit opravný doklad'), 'names an act its menu does not offer')
  })

  it('asks to cancel an unpaid corrective document by its own name', async () => {
    let { invoice, repository } = await anUnpaidInvoice()
    let decrease = await repository.issueCorrection(
      invoice.id,
      {
        actKey: null,
        change: -5000,
        dueDate: null,
        issueDate: Temporal.PlainDate.from('2026-07-24'),
        reason: 'Chybí číslo projektu',
      },
      { displayName: EDITOR.displayName, id: 'a1' },
    )
    let html = await (await askWith(repository, `${addressOf(decrease, 'cancel')}?card`)).text()

    assert.ok(html.includes(`Stornovat opravný doklad ${decrease.number}?`))
  })

  it('asks to write off a corrective document by its own name', async () => {
    let { invoice, repository } = await anUnpaidInvoice()
    let increase = await repository.issueCorrection(
      invoice.id,
      {
        actKey: null,
        change: 50000,
        dueDate: Temporal.PlainDate.from('2026-08-14'),
        issueDate: Temporal.PlainDate.from('2026-07-24'),
        reason: 'Doplnění práce navíc',
      },
      { displayName: EDITOR.displayName, id: 'a1' },
    )
    let html = await (await askWith(repository, `${addressOf(increase, 'write-off')}?card`)).text()

    assert.ok(html.includes(`Odepsat opravný doklad ${increase.number}?`))
  })
})
