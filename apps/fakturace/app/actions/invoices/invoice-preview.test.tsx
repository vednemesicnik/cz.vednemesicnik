import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { logger } from 'remix/middleware/logger'
import { session } from 'remix/middleware/session'
import { Session } from 'remix/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import { AUTHORIZATION_TTL_MS, EDITOR_SESSION_KEY } from '../../auth/session.server.ts'
import type { StoredEditor } from '../../auth/session.server.ts'
import { createSeedState } from '../../data/fixtures.server.ts'
import { createInMemoryInvoiceRepository } from '../../data/in-memory-invoice-repository.server.ts'
import type { DocumentVersion } from '../../domain/document-version.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { editMode, invoiceState } from '../../domain/invoice.ts'
import type { InvoiceFormValues } from '../../domain/invoice-form.ts'
import { toFormData, toFormValues } from '../../domain/invoice-form.ts'
import { NO_NUMBER } from './invoice-sheet-pages.ts'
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
import { routes } from '../../routes.ts'
import type { AppContext } from '../../router.ts'
import controller from './controller.tsx'

/**
 * The preview screen and the sheet it frames are two documents, and the whole design
 * rests on the browser keeping them apart (`02 Zkouška tvar a doklad - doklad.dc.html` 06). What that buys is
 * only real if the screen hands the sheet over intact, so these drive the actual route.
 *
 * The escaping test is the one worth having. The renderer escapes the invoice's text
 * into HTML, and escapes that string again on its way into the `srcdoc` attribute — two
 * layers that are both the renderer's. A third, added by hand in the belief that an
 * attribute needs it, puts `&amp;amp;` on a customer's name; escaping the `<` instead
 * yields a frame with nothing in it. Neither is caught by a type.
 */

const EDITOR = { displayName: 'Marek Vzorový', email: 'marek@vednemesicnik.test' }

const SIGN_IN_PROBE = '/__seed-session'

/** Both characters HTML cares about, in a name a customer could plausibly carry. */
const AWKWARD_NAME = 'Dílna & spol. <s.r.o.>'

function seedWithAwkwardCustomer() {
  let state = createSeedState()
  let issued = state.invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return {
    invoice: issued,
    state: {
      ...state,
      invoices: state.invoices.map((invoice): Invoice =>
        invoice.id === issued.id
          ? { ...invoice, customer: { ...invoice.customer, name: AWKWARD_NAME } }
          : invoice,
      ),
    },
  }
}

/*
 * The repository is a parameter rather than a detail of this function because the POSTs
 * below are about what the store did: `Uložit a náhled` is only half a save if the row
 * it redirects to is not there, and an invalid form is only refused if nothing appeared.
 */
function testRouter(
  state = createSeedState(),
  repository = createInMemoryInvoiceRepository(state),
) {
  let router = createRouter<AppContext>({
    middleware: [
      logger(),
      render(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
      loadAuth(async () => ({ allowed: true, editor: EDITOR })),
      loadRepository(repository),
      /* Never read on this route — the preview neither files a document nor sends one.
         They are here because `AppContext` is what the controller is typed against. */
      loadDocuments({} as InvoicePdf),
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

/** A signed-in browser: the session cookie the probe route hands out. */
async function browserWithSession(router: ReturnType<typeof testRouter>) {
  let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
  let setCookie = seeded.headers.get('Set-Cookie')
  assert.ok(setCookie, 'the probe route stored no session')

  return setCookie.slice(0, setCookie.indexOf(';'))
}

/**
 * The form's own submit, token and all.
 *
 * The token is read off the rendered form rather than handed over by the probe, which
 * is the only thing that proves the page ships a `<CsrfField />` the action accepts —
 * a form that lost it looks perfectly fine until the first click.
 */
async function submitForm(
  router: ReturnType<typeof testRouter>,
  {
    action,
    fields = {},
    intent,
    values,
  }: { action: string; fields?: Record<string, string>; intent: string; values: InvoiceFormValues },
) {
  let cookie = await browserWithSession(router)

  let form = await router.fetch(
    new Request(`http://localhost${routes.invoices.new.href()}`, { headers: { cookie } }),
  )
  assert.equal(form.status, 200)

  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(await form.text())
  assert.ok(token, 'the invoice form rendered no CSRF token')

  let body = toFormData(values)
  for (let [name, value] of Object.entries(fields)) body.set(name, value)
  body.set('_csrf', token[1]!)
  body.set('intent', intent)

  return await router.fetch(
    new Request(`http://localhost${action}`, { body, headers: { cookie }, method: 'POST' }),
  )
}

/** A bare POST to one of the doklad's own actions, carrying nothing but the token. */
async function postTo(router: ReturnType<typeof testRouter>, action: string) {
  let cookie = await browserWithSession(router)

  let form = await router.fetch(
    new Request(`http://localhost${routes.invoices.new.href()}`, { headers: { cookie } }),
  )
  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(await form.text())
  assert.ok(token, 'the invoice form rendered no CSRF token')

  let body = new FormData()
  body.set('_csrf', token[1]!)

  return await router.fetch(
    new Request(`http://localhost${action}`, { body, headers: { cookie }, method: 'POST' }),
  )
}

/** The rendered preview of an invoice already in the store. */
async function previewOf(router: ReturnType<typeof testRouter>, invoice: Invoice) {
  let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
  let setCookie = seeded.headers.get('Set-Cookie')
  assert.ok(setCookie, 'the probe route stored no session')

  let response = await router.fetch(
    new Request(`http://localhost${routes.invoices.preview.href({ id: invoice.id })}`, {
      headers: { cookie: setCookie.slice(0, setCookie.indexOf(';')) },
    }),
  )

  assert.equal(response.status, 200)
  return await response.text()
}

function anIssuedInvoice(): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')
  return issued
}

function aStoredDraft(): Invoice {
  let draft = createSeedState().invoices.find((invoice) => invoice.number === null)
  assert.ok(draft, 'the fixtures no longer contain a draft')
  return draft
}

/* The state `6a` draws, picked by what it actually is rather than by position: due dates
   move the fixtures between sent, overdue and paid as the calendar advances. */
function aSentInvoice(): Invoice {
  let today = Temporal.Now.plainDateISO()
  let sent = createSeedState().invoices.find((invoice) => invoiceState(invoice, today) === 'sent')
  assert.ok(sent, 'the fixtures no longer contain a sent invoice')
  return sent
}

function aCancelledInvoice(): Invoice {
  let cancelled = createSeedState().invoices.find((invoice) => invoice.status === 'cancelled')
  assert.ok(cancelled, 'the fixtures no longer contain a cancelled invoice')
  return cancelled
}

/*
 * The fixtures file nothing, so an invoice with a document has to be given one — and it
 * has to be a whole one. The store deep-clones a version through its `snapshot`
 * (`in-memory-invoice-repository.server.ts:105-108`), so the stub other suites get away
 * with dies here rather than in the assertion.
 */
function seedWithVersion(invoice: Invoice) {
  let state = createSeedState()

  function filed(row: Invoice): DocumentVersion {
    return {
      createdAt: Temporal.PlainDateTime.from('2026-08-01T09:00:00'),
      createdBy: EDITOR.displayName,
      fileId: 'drive-1',
      fileName: 'faktura-20260001.pdf',
      fileUrl: 'https://drive.example/drive-1',
      id: 'version-1',
      invoiceId: row.id,
      sha256: 'f'.repeat(64),
      sizeBytes: 84_000,
      // A snapshot's own history is empty: it is what was rendered, not the rendering.
      snapshot: { ...row, versions: [] },
      versionNumber: 1,
    }
  }

  return {
    ...state,
    invoices: state.invoices.map((row): Invoice =>
      row.id === invoice.id ? { ...invoice, versions: [filed(invoice)] } : row,
    ),
  }
}

/*
 * No fixture is written off, so the state is built from a sent one. The write-off is a field
 * on the invoice rather than a status, which is why adding it is enough to reach the state.
 */
function aWrittenOffInvoice(): Invoice {
  return {
    ...aSentInvoice(),
    writeOff: {
      actKey: null,
      on: Temporal.PlainDate.from('2026-08-01'),
      reason: 'Odběratel v likvidaci',
    },
  }
}

describe('the preview screen', () => {
  /*
   * `6d`, the third shape of the bar: on a paper invoice waiting for its handover the state's
   * *Vytisknout* and the sheet's *Tisknout* are one act, drawn once as the primary, and the
   * band after printing stands under the bar because this is where the print landing leaves people.
   */
  it('draws one print button as the primary, and the band that waits for Předáno', async () => {
    let state = createSeedState()
    let invoice = state.invoices.find((row) => row.number !== null)
    assert.ok(invoice, 'the fixtures no longer contain an issued invoice')
    let paper: Invoice = {
      ...invoice,
      delivery: 'print',
      payment: 'bank',
      payments: [],
      printedOn: Temporal.PlainDate.from('2026-07-28'),
      sentOn: null,
      sentVia: null,
      status: 'issued',
      writeOff: null,
    }
    state.invoices = state.invoices.map((row) => (row.id === paper.id ? paper : row))

    let html = await previewOf(testRouter(state), paper)

    assert.equal(html.match(/>Tisknout</g)?.length, 1, 'printing stands twice on the bar')
    assert.ok(!html.includes('>Vytisknout<'), 'the bar links to the screen it is on')
    assert.ok(html.includes('Předání dokladu není zaznamenané'))
    assert.ok(html.includes('>Předáno osobně<'))
  })

  it('hangs the sheet in a frame that can be printed but cannot run anything', async () => {
    let html = await previewOf(testRouter(), anIssuedInvoice())

    assert.match(html, /<iframe[^>]*\ssrcdoc=/)
    /* `allow-same-origin` and `allow-modals` are what let the button beside the frame open
       the print dialog on its window; the absence of `allow-scripts` is what keeps behaviour
       out of a document that becomes a PDF. */
    assert.match(html, /sandbox="allow-same-origin allow-modals"/)
    assert.doesNotMatch(html, /allow-scripts/)
  })

  it('replaces the way back rather than doubling it', async () => {
    let html = await previewOf(testRouter(), anIssuedInvoice())

    assert.ok(html.includes('Faktury vydané'), 'the trail lost the section it starts from')
    assert.ok(!html.includes('Zpět na přehled'), 'the breadcrumb and a button both go back')
    /* The breadcrumb's middle segment already links to the detail, so a button saying so
       is a second name for one target — the notes under `6a` and `6d` both rule it out. */
    assert.ok(!html.includes('Zpět na doklad'), 'a named back button sits beside the trail')
  })

  /*
   * A draft is a row like any other, so the trail names it and links to it. What it is called
   * is not this screen's to choose: `detail/component.tsx` says *Koncept* one screen
   * away, and `Adresy a routování 10a` puts one name on one target.
   *
   * The capital is the rule, not a typo — 10a: *„Každý úsek drobečku začíná velkým písmenem;
   * číslo dokladu zůstává číslem."* A lowercase segment beside `Nastavení / Číselníky` reads as
   * a mistake, because the rule that would explain it is not visible on the screen.
   */
  it('names a stored draft the way its own screen does, and links there', async () => {
    let draft = aStoredDraft()
    let html = await previewOf(testRouter(), draft)

    assert.ok(
      html.includes(`href="${routes.invoices.detail.href({ id: draft.id })}"`),
      'the trail gave a stored draft no way back to itself',
    )
    assert.ok(html.includes('>Koncept<'), 'the draft is called something else in the trail')
    assert.ok(!html.includes('>koncept<'), 'a breadcrumb segment starts with a capital')
  })

  /*
   * Two layers, both the renderer's: `&` becomes `&amp;` as the name is written into the
   * sheet's HTML, and that `&` becomes `&amp;` again as the sheet lands in the attribute.
   * So `&amp;amp;` in the response is the shape of it being done exactly right.
   */
  it('escapes what goes into the frame twice, and by nobody a third time', async () => {
    let { invoice, state } = seedWithAwkwardCustomer()
    let html = await previewOf(testRouter(state), invoice)

    assert.ok(
      html.includes('Dílna &amp;amp; spol. &amp;lt;s.r.o.&amp;gt;'),
      'the name did not survive the trip into srcdoc intact',
    )
    assert.ok(!html.includes('&amp;amp;amp;'), 'something escaped the name a third time')
  })

  /*
   * `6a` puts two things on the right of the bar and no more: what can be done with the
   * sheet, then the one action the state is asking for.
   *
   * The two sheet actions produce different documents — the print dialog draws the sheet
   * from today's data, the download hands over the file written at issue — so the naming
   * is the whole point. While the button said *Tisknout / uložit PDF* the screen promised
   * a file twice and delivered two different ones, and nothing about that was visible.
   */
  it('promises a file once, and prints under its own name', async () => {
    let invoice = anIssuedInvoice()
    let html = await previewOf(testRouter(seedWithVersion(invoice)), invoice)

    assert.ok(html.includes('>Tisknout<'), 'the way to paper lost its name')
    assert.ok(!html.includes('uložit PDF'), 'printing still promises a file as well as paper')
    assert.ok(
      html.includes(`href="${routes.invoices.document.href({ id: invoice.id })}"`),
      'the bar offers no way to the filed document',
    )
    assert.equal(
      html.split('Stáhnout PDF').length - 1,
      1,
      'more than one control on the screen says PDF',
    )
  })

  /* `7d` governs this bar as well as the detail's header, which is why the label is not
     written here: it comes from `invoiceActions`, and a second copy is how the two would
     drift apart. */
  it('promotes the action the state is asking for', async () => {
    let invoice = aSentInvoice()
    let html = await previewOf(testRouter(seedWithVersion(invoice)), invoice)

    assert.ok(
      html.includes('Označit jako zaplacenou'),
      'a sent invoice’s bar does not ask for the one thing it is waiting on',
    )
  })

  /* *"Stav bez primární akce má lištu bez primárního tlačítka"* — the bar does not invent
     one because the space is free, and the detail's header behaves the same way. */
  it('leaves the bar without a primary where the state asks for nothing', async () => {
    let invoice = aCancelledInvoice()
    let html = await previewOf(testRouter(seedWithVersion(invoice)), invoice)

    assert.ok(html.includes('>Tisknout<'), 'a cancelled invoice can still be printed')
    assert.ok(
      !html.includes('Označit jako zaplacenou'),
      'a cancelled invoice’s bar asks to be paid',
    )
  })

  /* The write-off is the third such state, and the only one whose way back is a whole
     action: `7f` keeps it in the menu, so the bar — which carries no menu — shows neither
     it nor anything in its place. */
  it('offers a written-off invoice the sheet and nothing to do with the debt', async () => {
    let invoice = aWrittenOffInvoice()
    let html = await previewOf(testRouter(seedWithVersion(invoice)), invoice)

    assert.equal(
      invoiceState(invoice, Temporal.Now.plainDateISO()),
      'uncollectible',
      'the invoice this asserts about is not written off',
    )
    assert.ok(html.includes('>Tisknout<'), 'a written-off invoice can still be printed')
    assert.ok(html.includes('Stáhnout PDF'), 'the filed document is out of reach')
    assert.ok(!html.includes('Vrátit odpis'), 'the bar carries an act that belongs to the menu')
  })

  /*
   * A draft has no filed version, and `03 Základ a vstupy` is explicit that what does not exist
   * disappears rather than greying out. Its primary reads *Vystavit* because that is what
   * the table says; a wording that depends on the delivery would go into the table, for this
   * bar and the detail's header at once.
   */
  it('offers a draft no download, and still asks it to be issued', async () => {
    let draft = aStoredDraft()
    let html = await previewOf(testRouter(), draft)

    assert.ok(!html.includes('Stáhnout PDF'), 'a draft is offered a document it does not have')
    assert.ok(
      !html.includes(routes.invoices.document.href({ id: draft.id })),
      'a draft’s bar links to a file that was never filed',
    )
    assert.ok(html.includes('Vystavit'), 'the draft’s bar does not ask for what the state wants')
  })

  /*
   * `6d`: *„Podtitul nese uloženost, nic jiného."* A doklad with a number is issued, so
   * its saved-ness is settled and the line is not drawn — asserted by absence, because a
   * changed string would pass a test that only looked for the new one.
   */
  it('says whether the work is saved, and only where that is still a question', async () => {
    let draftHtml = await previewOf(testRouter(), aStoredDraft())
    let issuedHtml = await previewOf(testRouter(), anIssuedInvoice())

    assert.ok(draftHtml.includes('Uloženo. Číslo dostane při vystavení.'))
    assert.ok(
      draftHtml.includes(`Faktura ${NO_NUMBER}`),
      'the bar calls the draft something the sheet under it does not',
    )
    assert.ok(!issuedHtml.includes('Uloženo'), 'an issued invoice is told it is saved')
  })

  /* `7d`: *„Akt formuláře na liště nestojí v žádném stavu."* The values are saved before
     the screen opens, so there is nothing here to save and nothing to go back to that the
     breadcrumb does not already reach. */
  it('asks for none of the form’s acts', async () => {
    let html = await previewOf(testRouter(), aStoredDraft())

    assert.ok(!html.includes('Uložit koncept'), 'the bar carries the form’s save')
    assert.ok(!html.includes('Uložit změny'), 'the bar carries the form’s save')
    assert.ok(!html.includes('Zpět k úpravám'), 'the bar carries a way back to the form')
  })

  /*
   * This screen skips `Layout`, which is where every other screen's `<main>` comes from, so
   * the landmarks are drawn here or nowhere. The names are `04 Navigace a hlášky`'s, spec *Drobečky
   * a hlavička stránky*.
   */
  it('says which part is the chrome and which part is the document', async () => {
    let html = await previewOf(testRouter(), anIssuedInvoice())

    assert.match(html, /<header[\s>]/)
    assert.match(html, /<main[\s>]/)
    assert.match(html, /<nav aria-label="Cesta ke stránce">/)
    /* Two assertions rather than one pattern across both attributes, which would be pinning
       the order the renderer happens to write them in. */
    assert.match(html, /aria-label="Akce s dokladem"/)
    assert.match(html, /role="group"/)
  })
})

/*
 * `Uložit a náhled` — `Doklad 6d` and `Vytvoření faktury 5a`. The button names one act
 * with two halves, so both halves are what these check: what the store holds afterwards,
 * and where the browser is sent.
 *
 * The redirect is the reason the screen has an address at all. A rendered response here
 * would be a document at no URL — unshareable, and re-posted by every refresh.
 */
describe('saving from the form and landing on the preview', () => {
  /** The fixtures' own draft, read back as the form would submit it. */
  function validValues(): { values: InvoiceFormValues; year: number } {
    let draft = aStoredDraft()
    return { values: toFormValues(draft), year: draft.issueDate.year }
  }

  async function countInvoices(
    repository: ReturnType<typeof createInMemoryInvoiceRepository>,
    year: number,
  ) {
    return (await repository.listInvoices(year)).length
  }

  it('stores the new invoice and redirects to the doklad it just wrote', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let router = testRouter(undefined, repository)
    let { values, year } = validValues()
    let before = await countInvoices(repository, year)

    let response = await submitForm(router, {
      action: routes.invoices.create.href(),
      intent: 'save-and-preview',
      values,
    })

    assert.equal(response.status, 303)
    let location = response.headers.get('Location') ?? ''
    assert.match(location, /^\/invoices\/issued\/[^/]+\/preview$/)
    assert.equal(
      await countInvoices(repository, year),
      before + 1,
      'the preview opened over a doklad the store never gained',
    )

    let id = location.slice('/invoices/issued/'.length, -'/preview'.length)
    assert.ok(await repository.getInvoice(id), 'the redirect points at no row')
  })

  it('saves an edit of a stored draft and lands on that same doklad', async () => {
    let draft = aStoredDraft()
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let router = testRouter(undefined, repository)
    let values = toFormValues(draft)

    let response = await submitForm(router, {
      action: routes.invoices.update.href({ id: draft.id }),
      intent: 'save-and-preview',
      values: { ...values, note: 'Upraveno před náhledem' },
    })

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.invoices.preview.href({ id: draft.id }))

    let saved = await repository.getInvoice(draft.id)
    assert.equal(saved?.note, 'Upraveno před náhledem', 'the values were shown but not written')
  })

  /* `6d`: *„neprojde-li, vrací se souhrn chyb a neuloží se nic."* The stricter half of the
     two buttons — a koncept with errors has its own, `Uložit jako koncept` (`9c`). */
  it('refuses an invalid form and leaves the store alone', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let router = testRouter(undefined, repository)
    let { values, year } = validValues()
    let before = await countInvoices(repository, year)

    let response = await submitForm(router, {
      action: routes.invoices.create.href(),
      intent: 'save-and-preview',
      values: { ...values, customer: { ...values.customer, name: '' } },
    })

    assert.equal(response.status, 400)
    assert.equal(
      await countInvoices(repository, year),
      before,
      'a form that cannot be previewed was stored anyway',
    )
  })
})

/*
 * `9c`: *„Koncept se uloží i s chybami — vystavení je zamčené, dokud nejsou opravené."*
 *
 * Where the two buttons part company, and what each one is worth: an invoice being written
 * can be put down half-finished, and the lock it walks away from is on `Vystavit`.
 */
describe('putting a half-written invoice down', () => {
  /** The fixtures' draft with the description taken off every row, and the year it is in. */
  function halfWritten(): { values: InvoiceFormValues; year: number } {
    let draft = createSeedState().invoices.find((invoice) => invoice.number === null)
    assert.ok(draft, 'the fixtures no longer contain a draft')

    let values = toFormValues(draft)
    return {
      values: { ...values, items: values.items.map((item) => ({ ...item, description: '' })) },
      year: draft.issueDate.year,
    }
  }

  async function drafts(
    repository: ReturnType<typeof createInMemoryInvoiceRepository>,
    year: number,
  ) {
    return (await repository.listInvoices(year)).filter((invoice) => invoice.number === null)
  }

  /*
   * The rule `9c` grants has to survive the browser, not just the server. `Název / jméno` is
   * `required` because `5a` says the invoice needs it — and a native refusal would turn that
   * into a rule about the koncept, with the server never asked. `6d`'s other button keeps the
   * check, which is why this is an attribute on one button and not a deleted `required`.
   */
  it('lets the koncept button past the browser’s own check, and not the other one', async () => {
    let router = testRouter()
    let cookie = await browserWithSession(router)

    let response = await router.fetch(
      new Request(`http://localhost${routes.invoices.new.href()}`, { headers: { cookie } }),
    )
    let html = await response.text()

    /* The button's own tag, not a window of bytes before it: the head gained a third control
       on 20 Aug 2026 and a fixed slice started reading its neighbour's attributes. */
    let buttonFor = (value: string) => {
      let at = html.indexOf(`value="${value}"`)
      assert.notEqual(at, -1, `no button carries ${value}`)
      return html.slice(html.lastIndexOf('<button', at), at)
    }

    assert.ok(
      buttonFor('save').includes('formnovalidate'),
      'the browser still blocks Uložit jako koncept',
    )
    assert.ok(
      !buttonFor('save-and-preview').includes('formnovalidate'),
      'Uložit a zobrazit náhled gave up its own check',
    )
    assert.ok(html.includes('required'), 'the form stopped marking what an invoice needs')
  })

  it('saves the koncept and gives back what was typed, gap and all', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let router = testRouter(undefined, repository)
    let { values, year } = halfWritten()
    let before = await drafts(repository, year)

    let response = await submitForm(router, {
      action: routes.invoices.create.href(),
      intent: 'save',
      values,
    })

    assert.equal(response.status, 303)

    let after = await drafts(repository, year)
    assert.equal(after.length, before.length + 1, 'the koncept the form said it saved')

    let saved = after.find((invoice) => !before.some((earlier) => earlier.id === invoice.id))
    assert.equal(saved?.items[0]?.description, '', 'the empty description came back filled in')
  })

  /* The other button on the same values, so it is the pair that is held — otherwise both
     rules could drift to the same answer and nothing here would notice. */
  it('refuses the same values for Uložit a náhled', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let router = testRouter(undefined, repository)
    let { values, year } = halfWritten()
    let before = await drafts(repository, year)

    let response = await submitForm(router, {
      action: routes.invoices.create.href(),
      intent: 'save-and-preview',
      values,
    })

    assert.equal(response.status, 400)
    assert.equal((await drafts(repository, year)).length, before.length)
  })

  /* The one thing neither button may do: `invoices.issue_date` is NOT NULL, and a date
     invented to satisfy it is the date a number series would later stand on. */
  it('refuses a koncept with no issue date, which no row can hold', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let router = testRouter(undefined, repository)
    let { values, year } = halfWritten()
    let before = await drafts(repository, year)

    let response = await submitForm(router, {
      action: routes.invoices.create.href(),
      intent: 'save',
      values: { ...values, issueDate: '' },
    })
    let html = await response.text()

    assert.equal(response.status, 400)
    assert.equal((await drafts(repository, year)).length, before.length)

    /*
     * `9c`: the summary stands above the form *"vždy, když odeslání neprošlo"*, and the field
     * carries the mark — *"chyba se hlásí u pole, ne jen v horní hlášce"*. A refusal that
     * turns on one date is the case where both are easiest to lose: the message is a field's,
     * so nothing reaches the block above, and the input is drawn by an island rather than by
     * `Field`, so nothing sets `aria-invalid` for the frame to hang off.
     */
    assert.ok(html.includes('Fakturu nelze uložit'), 'the refusal drew no summary at all')
    assert.ok(html.includes('Vyplňte datum vystavení ve tvaru dd.mm.rrrr.'))
    assert.match(
      html,
      /<input[^>]*aria-invalid="true"[^>]*name="issueDate"|<input[^>]*name="issueDate"[^>]*aria-invalid="true"/,
      'the date says it is wrong and does not look it',
    )
  })

  /* What `9c` permits, it permits a koncept. An issued invoice re-files its PDF on every
     save (`5b`), so the same values there would put the holes in the customer's hands. */
  it('refuses the same edit of an invoice already issued', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let router = testRouter(undefined, repository)

    /* Issued and not yet gone out: one the customer already holds is refused earlier and
       for a different reason, which would pass this test without proving anything. */
    let issued = createSeedState().invoices.find((invoice) => editMode(invoice) === 'recorded')
    assert.ok(issued, 'the fixtures no longer contain an issued invoice that may be edited')

    let values = toFormValues(issued)

    let response = await submitForm(router, {
      action: routes.invoices.update.href({ id: issued.id }),
      intent: 'save',
      values: { ...values, items: values.items.map((item) => ({ ...item, description: '' })) },
    })

    assert.equal(response.status, 400)
    assert.notEqual(
      (await repository.getInvoice(issued.id))?.items[0]?.description,
      '',
      'the issued document lost the description it prints',
    )
  })

  /*
   * `9c/1`: *„každý bod je odkaz, který skočí na pole"* and *„při pokusu o vystavení se
   * vyskočí souhrn a fokus na první chybu"*. Both halves are about a refused act, which is
   * what tells them apart from the band above.
   */
  it('takes the reader to the first thing that stopped the save', async () => {
    let router = testRouter()
    let { values } = halfWritten()

    let response = await submitForm(router, {
      action: routes.invoices.create.href(),
      intent: 'save',
      values: {
        ...values,
        items: values.items.map((item, index) =>
          index === 0 ? { ...item, unitPrice: '500 Kč' } : item,
        ),
      },
    })
    let html = await response.text()

    assert.equal(response.status, 400)
    assert.ok(html.includes('Fakturu nelze uložit'))
    assert.ok(
      html.includes('href="#row-0-unitPrice"'),
      'the summary named a field and took nobody there',
    )
    assert.match(
      html,
      /<input[^>]*id="row-0-unitPrice"[^>]*autofocus|<input[^>]*autofocus[^>]*id="row-0-unitPrice"/,
      'the caret was left wherever the browser put it',
    )
  })

  /*
   * *„Poslední prázdný řádek tabulky do toho nepadá — dokud je prázdný celý, není položkou"*
   * (`Chybový stav pole`), and design calls this the likeliest way the decision gets broken
   * in code: a row nobody has touched, marked for lacking what it was never asked for.
   */
  it('leaves the blank row at the end of the table unmarked', async () => {
    let router = testRouter()
    let { values } = halfWritten()

    let response = await submitForm(router, {
      action: routes.invoices.create.href(),
      intent: 'save-and-preview',
      values: {
        ...values,
        items: [...values.items, { description: '', quantity: '1', unit: 'ks', unitPrice: '' }],
      },
    })
    let html = await response.text()

    assert.equal(response.status, 400)
    assert.match(
      html,
      /<input[^>]*id="row-0-description"[^>]*data-loud|<input[^>]*data-loud[^>]*id="row-0-description"/,
      'no row was marked at all, so this proves nothing about the last one',
    )

    let blankRow = html.slice(html.indexOf('id="row-' + values.items.length + '-description"'))
    assert.ok(
      !blankRow.slice(0, blankRow.indexOf('</tr>')).includes('data-loud'),
      'the add row was told off for being empty',
    )
  })

  /**
   * `9c/7` and `04 Navigace a hlášky` → **Banner a souhrn chyb**, 19. 8. 2026: *„pás patří záznamu a jde
   * s ním na každou obrazovku, kde ten záznam je"*. The doklad's band carries an *Upravit*, and
   * the screen it leads to used to answer that sentence with nothing at all.
   */
  describe('and opening it again', () => {
    /** The koncept the form saved, back out of the store. */
    async function savedKoncept(
      router: ReturnType<typeof testRouter>,
      repository: ReturnType<typeof createInMemoryInvoiceRepository>,
      values: InvoiceFormValues,
      year: number,
    ) {
      let before = await drafts(repository, year)
      await submitForm(router, { action: routes.invoices.create.href(), intent: 'save', values })

      let saved = (await drafts(repository, year)).find(
        (invoice) => !before.some((earlier) => earlier.id === invoice.id),
      )
      assert.ok(saved, 'nothing was saved to open again')
      return saved
    }

    async function editPage(router: ReturnType<typeof testRouter>, id: string) {
      let cookie = await browserWithSession(router)
      let response = await router.fetch(
        new Request(`http://localhost${routes.invoices.edit.href({ id })}`, {
          headers: { cookie },
        }),
      )

      assert.equal(response.status, 200)
      return await response.text()
    }

    it('carries the doklad’s band, with every bullet a link to its field', async () => {
      let repository = createInMemoryInvoiceRepository(createSeedState())
      let router = testRouter(undefined, repository)
      let { values, year } = halfWritten()
      let saved = await savedKoncept(router, repository, values, year)

      let html = await editPage(router, saved.id)

      assert.ok(html.includes('Fakturu nelze vystavit'), 'the form said nothing the doklad says')
      assert.ok(html.includes('Popis u položky 1: Vyplňte popis položky.'))
      assert.ok(
        html.includes('href="#row-0-description"'),
        'the bullet named a field and took nobody there',
      )

      /* The summary belongs to an act, and opening a koncept refuses nothing — so neither its
         heading nor the interruption that goes with it may appear here.

         Read from `<main>` on, which is where the page's own blocks begin, and with the card
         cut out of it: two empty live regions stand on every screen for what only the browser
         finds out — the shell's banner (`ui/screen-banner/`) above `<main>`, and the card's own
         (`ui/public/question-dialog.tsx`) after it — and an empty one announces nothing. */
      let content = html.slice(html.indexOf('<main')).replace(/<dialog[\s\S]*?<\/dialog>/g, '')
      assert.ok(!html.includes('Fakturu nelze uložit'), 'the band was drawn as a refusal')
      assert.ok(!content.includes('role="alert"'), 'the band interrupts a reader who asked for it')
      assert.ok(!html.includes('autofocus'), 'the caret was stolen from somebody opening a form')
    })

    /* Without this the bullet lands on a field that looks perfectly fine — on a
       twelve-row invoice worse than silence, because it promised to show and did not. */
    it('opens the field itself loud, sentence and all', async () => {
      let repository = createInMemoryInvoiceRepository(createSeedState())
      let router = testRouter(undefined, repository)
      let { values, year } = halfWritten()
      let saved = await savedKoncept(router, repository, values, year)

      let html = await editPage(router, saved.id)

      assert.match(
        html,
        /<input[^>]*id="row-0-description"[^>]*data-loud|<input[^>]*data-loud[^>]*id="row-0-description"/,
        'the field the bullet points at wears no frame',
      )
      assert.ok(html.includes('aria-describedby="row-0-description-error"'))
      assert.ok(html.includes('Popis: Vyplňte popis položky.'), 'the subrow lost its sentence')
    })

    it('opens a koncept with nothing missing without a red block', async () => {
      let repository = createInMemoryInvoiceRepository(createSeedState())
      let router = testRouter(undefined, repository)
      let { values, year } = halfWritten()
      let sound = {
        ...values,
        items: values.items.map((item) => ({ ...item, description: 'Grafické práce' })),
      }
      let saved = await savedKoncept(router, repository, sound, year)

      let html = await editPage(router, saved.id)

      assert.ok(!html.includes('Fakturu nelze'), 'a koncept that can be issued opened red')
    })

    /* *„Prázdný formulář se nesmí otevřít červený — jinak aplikace vyčítá člověku, že ještě
       nezačal."* There is no record here to know anything about. */
    it('leaves a new invoice clean', async () => {
      let router = testRouter()
      let cookie = await browserWithSession(router)

      let response = await router.fetch(
        new Request(`http://localhost${routes.invoices.new.href()}`, { headers: { cookie } }),
      )

      assert.ok(!(await response.text()).includes('Fakturu nelze'))
    })
  })

  it('refuses to issue the koncept it saved, and says what is missing', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let router = testRouter(undefined, repository)
    let { values, year } = halfWritten()
    let before = await drafts(repository, year)

    await submitForm(router, { action: routes.invoices.create.href(), intent: 'save', values })

    let after = await drafts(repository, year)
    let saved = after.find((invoice) => !before.some((earlier) => earlier.id === invoice.id))
    assert.ok(saved, 'nothing was saved to try issuing')

    let response = await postTo(router, routes.invoices.issue.href({ id: saved.id }))
    let html = await response.text()

    assert.equal(response.status, 422)
    assert.match(html, /Vyplňte popis položky/)

    /* `9g`: *„odmítnutí se kreslí jako banner na překreslené obrazovce s rozdělanou prací"* —
       so the answer is this doklad again, not the page `catchProblems` draws for the rules
       nobody guarded. */
    assert.ok(html.includes('Fakturu nelze vystavit'), 'the doklad came back without its band')
    assert.ok(!html.includes('Tohle nešlo'), 'the refusal fell through to the problem page')

    assert.equal(
      (await repository.getInvoice(saved.id))?.number,
      null,
      'the refusal spent a number on its way out',
    )
  })
})

/**
 * `9c/6` and `5a`, through the route: the table with nothing in it has words of its own, and
 * the ghost row under a table with lines is how one more arrives — both with scripting off,
 * where every change to the rows is a round trip.
 */
describe('the items table before it has a line', () => {
  function oneRow(): InvoiceFormValues {
    let values = toFormValues(aStoredDraft())
    return { ...values, items: values.items.slice(0, 1) }
  }

  function countOf(html: string, fragment: string): number {
    return html.split(fragment).length - 1
  }

  it('opens a new invoice on the empty table', async () => {
    let router = testRouter()
    let cookie = await browserWithSession(router)

    let response = await router.fetch(
      new Request(`http://localhost${routes.invoices.new.href()}`, { headers: { cookie } }),
    )
    let html = await response.text()

    assert.ok(html.includes('Zatím žádná položka'))
    assert.equal(countOf(html, 'name="item.description"'), 0, 'a blank row is still drawn')
    assert.equal(countOf(html, 'name="item.new"'), 0, 'the ghost row stands under no table')
  })

  it('lets the last row go, and shows the empty table in its place', async () => {
    let response = await submitForm(testRouter(), {
      action: routes.invoices.create.href(),
      intent: 'remove-item:0',
      values: oneRow(),
    })
    let html = await response.text()

    assert.ok(html.includes('Zatím žádná položka'))
    assert.equal(countOf(html, 'name="item.description"'), 0)
  })

  it('adds the first line to an empty table, with the ghost row under it', async () => {
    let response = await submitForm(testRouter(), {
      action: routes.invoices.create.href(),
      intent: 'add-item',
      values: { ...oneRow(), items: [] },
    })
    let html = await response.text()

    assert.ok(!html.includes('Zatím žádná položka'))
    assert.equal(countOf(html, 'name="item.description"'), 1)
    assert.equal(countOf(html, 'name="item.new"'), 1)
  })

  it('keeps what was typed into the ghost row as a line of its own', async () => {
    let values = oneRow()
    let response = await submitForm(testRouter(), {
      action: routes.invoices.create.href(),
      fields: { 'item.new': 'Tisk letáků' },
      intent: 'add-item',
      values,
    })
    let html = await response.text()

    assert.equal(countOf(html, 'name="item.description"'), 3)
    assert.match(
      html,
      /<input[^>]*id="row-1-description"[^>]*value="Tisk letáků"|<input[^>]*value="Tisk letáků"[^>]*id="row-1-description"/,
    )
  })
})
