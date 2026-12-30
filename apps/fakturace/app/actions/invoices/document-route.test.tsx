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

import { EDITOR_SESSION_KEY } from '../../auth/session.server.ts'
import type { StoredEditor } from '../../auth/session.server.ts'
import { createSeedState } from '../../data/fixtures.server.ts'
import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { createTestRepository } from '../../data/test-repository.server.ts'
import type { DocumentVersion } from '../../domain/document-version.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { namedAuthor } from '../../domain/person.ts'
import type { FetchedPdf, InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { MailSend } from '../../gas/mail-send.server.ts'
import { gasFailure } from '../../gas/signed-request.server.ts'
import { loadDocuments } from '../../middleware/documents.server.ts'
import { loadMail } from '../../middleware/mail.server.ts'
import { catchProblems } from '../../middleware/problems.server.tsx'
import { loadRepository } from '../../middleware/repository.server.ts'
import { loadTheme } from '../../middleware/theme.server.ts'
import { takeArrival, takeToasts } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import type { AppContext } from '../../router.ts'
import controller from './controller.tsx'
import {
  loadTestEditor,
  onlyPerson,
  renderPages,
  testThemeCookie,
} from '../../test-middleware.server.ts'

/**
 * The download, driven through the real route.
 *
 * What is worth testing here is not the bytes but the three answers around them: that a
 * document nobody filed is a 404 rather than an empty file, that a converter that is
 * down is a refusal rather than a corrupt download, and that the headers describe what
 * actually came back. The last one has no other guard — a wrong `Content-Type` is
 * invisible until a browser opens the file, and the local converter really does return
 * HTML.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

const SIGN_IN_PROBE = '/__seed-session'

/**
 * The fixtures file nothing, so the invoice under test is given a version by hand.
 *
 * With a real `snapshot`, because the store keeps one with every version. `versions: []` is the
 * seed's own shape, and `filed: false` is how a test asks for it back.
 */
function seedWithFiledDocument({ filed = true } = {}) {
  let state = createSeedState()
  let issued = state.invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  let version: DocumentVersion = {
    createdAt: Temporal.Instant.from('2026-07-28T09:04+02:00'),
    createdBy: namedAuthor(EDITOR.displayName),
    fileId: 'drive-1',
    fileName: 'faktura-20260001.pdf',
    fileUrl: 'https://drive.example/1',
    id: 'v1',
    invoiceId: issued.id,
    sha256: 'a'.repeat(64),
    sizeBytes: 84_000,
    snapshot: { ...issued, versions: [] },
    versionNumber: 1,
  }

  return {
    invoice: issued,
    state: {
      ...state,
      invoices: state.invoices.map((invoice): Invoice =>
        invoice.id === issued.id ? { ...invoice, versions: filed ? [version] : [] } : invoice,
      ),
    },
  }
}

function aPdf(
  name: string,
  answer?: ReturnType<typeof gasFailure>,
  contentType: FetchedPdf['contentType'] = 'application/pdf',
) {
  let pdf: InvoicePdf = {
    async fetchPdf(fileId) {
      return (
        answer ??
        ({
          // "Ahoj" — short enough to assert on, and proof the base64 was decoded.
          bytes: 'QWhvag==',
          contentType,
          fileId,
          fileUrl: 'https://drive.example/1',
          name,
          ok: true,
          sha256: 'a'.repeat(64),
        } as { ok: true } & FetchedPdf)
      )
    },
    /* Answers as the service would, because the repair renders before it files. The
       download tests never reach this; they used to be the only ones here. */
    async render(document) {
      return {
        fileId: `drive-${document.version ?? 1}`,
        fileUrl: `https://drive.example/${document.version ?? 1}`,
        ok: true,
        sha256: 'b'.repeat(64),
      }
    },
  }

  return pdf
}

async function testRouter(
  state: ReturnType<typeof createSeedState>,
  pdf: InvoicePdf,
  given?: InvoiceRepository,
) {
  let repository = given ?? (await createTestRepository(state))
  let router = createRouter<AppContext>({
    middleware: [
      logger(),
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
      loadTestEditor(onlyPerson(EDITOR)),
      loadRepository(repository),
      loadDocuments(pdf),
      loadMail({} as MailSend),
      catchProblems(),
      takeToasts(),
      takeArrival(),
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

async function signIn(router: Awaited<ReturnType<typeof testRouter>>): Promise<string> {
  let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
  let setCookie = seeded.headers.get('Set-Cookie')
  assert.ok(setCookie, 'the probe route stored no session')

  return setCookie.slice(0, setCookie.indexOf(';'))
}

/**
 * The session as it stands after a response, which is what a deferred message rides on.
 *
 * A request that writes nothing back sends no `Set-Cookie`, so the previous one still holds —
 * carrying it forward is what lets a flashed banner be read on the request after the one that
 * left it, and read only there.
 */
function cookieAfter(response: Response, previous: string): string {
  let setCookie = response.headers.get('Set-Cookie')

  return setCookie === null ? previous : setCookie.slice(0, setCookie.indexOf(';'))
}

async function visit(
  router: Awaited<ReturnType<typeof testRouter>>,
  href: string,
  cookie: string,
): Promise<Response> {
  return await router.fetch(new Request(`http://localhost${href}`, { headers: { cookie } }))
}

async function download(
  router: Awaited<ReturnType<typeof testRouter>>,
  invoice: Invoice,
  query = '',
) {
  let cookie = await signIn(router)

  return await visit(router, `${routes.invoices.document.href({ id: invoice.id })}${query}`, cookie)
}

describe('downloading the filed document', () => {
  it('hands over the bytes as an attachment under the name the service gave', async () => {
    let { invoice, state } = seedWithFiledDocument()
    let response = await download(await testRouter(state, aPdf('Faktura 20260014.pdf')), invoice)

    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Content-Type'), 'application/pdf')
    assert.match(response.headers.get('Content-Disposition') ?? '', /^attachment;/)
    assert.ok(
      (response.headers.get('Content-Disposition') ?? '').includes(
        "filename*=UTF-8''Faktura%2020260014.pdf",
      ),
    )
    assert.equal(await response.text(), 'Ahoj')
  })

  it('describes the fake converter’s HTML as HTML', async () => {
    let { invoice, state } = seedWithFiledDocument()
    let pdf = aPdf('20260014.html', undefined, 'text/html; charset=utf-8')
    let response = await download(await testRouter(state, pdf), invoice)

    assert.equal(response.headers.get('Content-Type'), 'text/html; charset=utf-8')
  })

  /* The name is whatever the file on Drive is called today; a page of HTML served from this
     origin would run with the editor's sign-in. */
  it('serves a file renamed to .html as the PDF the service filed, and lets no browser guess', async () => {
    let { invoice, state } = seedWithFiledDocument()
    for (let query of ['', '?mode=inline']) {
      let router = await testRouter(state, aPdf('20260014.html'))
      let response = await download(router, invoice, query)

      assert.equal(response.headers.get('Content-Type'), 'application/pdf', query)
      assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff', query)
    }
  })

  /* Nothing is cached: the URL names the invoice, and a correction files a new version
     behind the same address. */
  it('lets nothing keep a copy', async () => {
    let { invoice, state } = seedWithFiledDocument()
    let response = await download(await testRouter(state, aPdf('20260014.pdf')), invoice)

    assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
  })

  /* And says so in those words: the invoice is on the screen the person came from, so a
     404 reading "Faktura neexistuje." would send them hunting for a row that is there. */
  it('answers 404 where no document was ever filed', async () => {
    let { invoice, state } = seedWithFiledDocument({ filed: false })
    let response = await download(await testRouter(state, aPdf('20260014.pdf')), invoice)

    assert.equal(response.status, 404)
    assert.equal(await response.text(), 'Faktura zatím nemá uložený dokument.')
  })

  /*
   * A converter that is down no longer takes the doklad away. `7k`: *„vrátí se zpátky na
   * detail, kde stojí banner v obsahu pod hlavičkou"* — so the failure is a redirect and a
   * message left behind, and the retry it carries has to lead back to the address that just
   * failed rather than anywhere else.
   */
  it('comes back to the doklad and leaves the banner waiting there', async () => {
    let { invoice, state } = seedWithFiledDocument()
    let router = await testRouter(state, aPdf('20260014.pdf', gasFailure('not_found')))
    let cookie = await signIn(router)
    let href = routes.invoices.document.href({ id: invoice.id })
    let detailHref = routes.invoices.detail.href({ id: invoice.id })

    let failed = await visit(router, href, cookie)
    assert.equal(failed.status, 303)
    assert.equal(failed.headers.get('Location'), detailHref)

    cookie = cookieAfter(failed, cookie)
    let detail = await visit(router, detailHref, cookie)
    let html = await detail.text()

    /* The name the filing used, which is the one the person would have received — the
       answer that would have carried it never came. */
    assert.ok(html.includes(`Soubor faktura-${invoice.number}.pdf se nepodařilo stáhnout.`))
    assert.ok(html.includes(`href="${href}"`), 'the retry does not lead back to the same address')

    /* Read exactly once, which is the whole of "it goes on the next load": nothing stores
       that it was shown, and nothing stores that it was closed. */
    cookie = cookieAfter(detail, cookie)
    let again = await visit(router, detailHref, cookie)

    assert.ok(!(await again.text()).includes('se nepodařilo stáhnout'))
  })
})

/**
 * The repair the refused send offers, driven through the real route.
 *
 * The point of doing it here rather than against the transition is the wiring: the handler
 * has to render the sheet, file it, and store it as a **new** version — and the version
 * that failed has to still be there afterwards, because its hash is the only record that
 * the file was tampered with (`8b`, revised 12 Aug 2026).
 */
describe('making the filed document again', () => {
  /* The token comes off a rendered page rather than from the probe, as everywhere else
     here: a page that lost its `<CsrfField />` looks fine until the first click. */
  async function refile(router: Awaited<ReturnType<typeof testRouter>>, invoice: Invoice) {
    let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
    let setCookie = seeded.headers.get('Set-Cookie')
    assert.ok(setCookie, 'the probe route stored no session')
    let cookie = setCookie.slice(0, setCookie.indexOf(';'))

    let detail = await router.fetch(
      new Request(`http://localhost${routes.invoices.detail.href({ id: invoice.id })}`, {
        headers: { cookie },
      }),
    )
    let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(await detail.text())
    assert.ok(token, 'the detail rendered no CSRF token')

    return await router.fetch(
      new Request(`http://localhost${routes.invoices.refileDocument.href({ id: invoice.id })}`, {
        body: new URLSearchParams({ _csrf: token[1]!, kind: 'invoice' }),
        headers: { cookie },
        method: 'POST',
      }),
    )
  }

  it('files a new version and leaves the one that failed standing', async () => {
    let { invoice, state } = seedWithFiledDocument()
    let repository = await createTestRepository(state)
    let router = await testRouter(state, aPdf('20260014.pdf'), repository)

    let response = await refile(router, invoice)
    let stored = await repository.getInvoice(invoice.id)

    assert.equal(response.status, 303)
    assert.deepEqual(
      stored?.versions.map((documentVersion) => documentVersion.versionNumber),
      [1, 2],
    )
    assert.equal(
      stored?.versions[0]?.sha256,
      'a'.repeat(64),
      'the hash that proved the file was tampered with is gone',
    )
    assert.equal(stored?.history.at(-1)?.kind, 'refiled')
  })

  /* Back to sending, not to the doklad: the person was in the middle of it. */
  it('returns to the screen the person was on', async () => {
    let { invoice, state } = seedWithFiledDocument()
    let response = await refile(await testRouter(state, aPdf('20260014.pdf')), invoice)

    assert.match(response.headers.get('Location') ?? '', /\/send\?kind=invoice$/)
  })
})

/**
 * The same bytes down the same path, one header apart (`8b`).
 *
 * What separates the two modes is not the resource but what the browser is asked to do
 * with it — and, when the fetch fails, where the person was left standing (`9g`, *"Hláška
 * patří tam, kde člověk stojí"*). A download navigates its own panel away and answers with
 * the refusal the app already had; an opened document leaves the send screen untouched, so
 * its failure is a page in the panel that was opened for it.
 */
describe('opening the filed document instead of downloading it', () => {
  it('asks the browser to show the file rather than save it', async () => {
    let { invoice, state } = seedWithFiledDocument()
    let response = await download(
      await testRouter(state, aPdf('Faktura 20260014.pdf')),
      invoice,
      '?mode=inline',
    )

    assert.equal(response.status, 200)
    assert.match(response.headers.get('Content-Disposition') ?? '', /^inline;/)
    assert.equal(await response.text(), 'Ahoj')
  })

  /* The name rides on `inline` too: it names the tab and fills in the browser's own Save
     button, so leaving it off makes both anonymous. */
  it('still names the file', async () => {
    let { invoice, state } = seedWithFiledDocument()
    let response = await download(
      await testRouter(state, aPdf('Faktura 20260014.pdf')),
      invoice,
      '?mode=inline',
    )

    assert.ok(
      (response.headers.get('Content-Disposition') ?? '').includes(
        "filename*=UTF-8''Faktura%2020260014.pdf",
      ),
    )
  })

  /* Anything but `inline` is a download — the mode is opt-in, so an old link, a typo or a
     stripped query cannot silently change what the menu's Stáhnout PDF does. */
  it('keeps every other value on the download path', async () => {
    let { invoice, state } = seedWithFiledDocument()

    for (let query of ['', '?mode=', '?mode=attachment', '?mode=Inline', '?inline']) {
      let response = await download(await testRouter(state, aPdf('20260014.pdf')), invoice, query)

      assert.match(
        response.headers.get('Content-Disposition') ?? '',
        /^attachment;/,
        `${query || '(no query)'} was served inline`,
      )
    }
  })

  /*
   * The page in the empty panel, and the one property of it nobody may borrow: it carries
   * no way back into the app. A link would open a second copy of the half-written message
   * in a second panel — see `document-panel.tsx`.
   */
  it('answers a failed fetch with a page that has no way back into the app', async () => {
    let { invoice, state } = seedWithFiledDocument()
    let response = await download(
      await testRouter(state, aPdf('20260014.pdf', gasFailure('not_found'))),
      invoice,
      '?mode=inline',
    )

    let html = await response.text()

    assert.equal(response.status, 502)
    assert.ok(html.includes('Dokument se nepodařilo vydat'))
    assert.ok(html.includes('Zkusit znovu'), 'the panel offers no way to ask again')
    assert.ok(html.includes('tenhle můžete zavřít'), 'nothing says where the message went')

    /*
       Counted rather than searched for: the page's own address starts with the list's
       path, so looking for that string finds the retry link and proves nothing. What the
       rule actually says is that there is one way out of this page and it leads back to
       the same document. */
    let links = [...html.matchAll(/<a\b[^>]*href="([^"]*)"/g)].map((match) => match[1])

    assert.deepEqual(
      links,
      [`${routes.invoices.document.href({ id: invoice.id })}?mode=inline`],
      'the panel offers a way into the app, which would open a second copy of the work',
    )
    assert.ok(!html.includes('Faktury vydané'), 'the panel drew the app navigation')
  })
})
