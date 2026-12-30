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
import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { createTestRepository } from '../../data/test-repository.server.ts'
import type { Invoice } from '../../domain/invoice.ts'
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
 * The two round trips that end back on the send screen, driven through the real routes.
 *
 * `8b`'s *Vystavit dokument znovu* is one and the branch switcher is the other, and they are one
 * subject: the screen composes from the template, so a message somebody wrote would be gone by
 * the time it comes back. Both post the form, flash the draft and redirect — what these hold
 * down is that the written message is what waits there afterwards, and only once, so a reload or
 * the next visit starts from the template again.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

const SIGN_IN_PROBE = '/__seed-session'

/** Answers as the converter would; the repair files a document before it redirects. */
const PDF: InvoicePdf = {
  async fetchPdf() {
    throw new Error('the repair never fetches a filed document')
  },
  async render(document) {
    return {
      fileId: `drive-${document.version ?? 1}`,
      fileUrl: `https://drive.example/${document.version ?? 1}`,
      ok: true,
      sha256: 'b'.repeat(64),
    }
  },
}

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

/** An issued invoice from the fixtures, with the filed document the repair makes again. */
async function anInvoice() {
  let state = createSeedState()
  let issued = state.invoices.find(
    (invoice) => invoice.number !== null && invoice.series !== 'correction',
  )
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  let repository = await createTestRepository(state)
  let invoice = await repository.recordDocumentVersion(
    issued.id,
    {
      createdBy: namedAuthor(EDITOR.displayName),
      fileId: 'drive-file-1',
      fileName: 'faktura.pdf',
      fileUrl: 'https://drive.example/drive-file-1',
      id: 'dv1',
      sha256: 'a'.repeat(64),
      sizeBytes: 84_000,
      snapshot: issued,
    },
    namedAuthor(EDITOR.displayName),
  )

  return { invoice, repository, router: await testRouter(repository) }
}

async function sendScreen(
  router: Awaited<ReturnType<typeof testRouter>>,
  cookie: string,
  invoice: Invoice,
  kind = 'invoice',
) {
  let response = await router.fetch(
    new Request(
      `http://localhost${routes.invoices.compose.href({ id: invoice.id })}?kind=${kind}`,
      {
        headers: { cookie },
      },
    ),
  )
  assert.equal(response.status, 200)

  return await response.text()
}

function valueOf(html: string, name: string): string | undefined {
  let tag = new RegExp(`<(?:input|textarea)[^>]*name="${name}"[^>]*>`).exec(html)?.[0]
  if (tag === undefined) return undefined
  if (tag.startsWith('<textarea')) {
    return new RegExp(`${tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([\\s\\S]*?)</textarea>`).exec(
      html,
    )?.[1]
  }

  return /value="([^"]*)"/.exec(tag)?.[1]
}

/** What pressing the banner's button posts: the whole send form, sent to the repair. */
async function refile(
  router: Awaited<ReturnType<typeof testRouter>>,
  cookie: string,
  invoice: Invoice,
  fields: Record<string, string | string[]>,
) {
  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(await sendScreen(router, cookie, invoice))
  assert.ok(token, 'the send screen rendered no CSRF token')

  let body = new FormData()
  body.set('_csrf', token[1]!)
  for (let [name, value] of Object.entries(fields)) {
    for (let each of [value].flat()) body.append(name, each)
  }

  return await router.fetch(
    new Request(`http://localhost${routes.invoices.refileDocument.href({ id: invoice.id })}`, {
      body,
      headers: { cookie },
      method: 'POST',
    }),
  )
}

/** What pressing the switcher posts: the whole send form, to the send route, with `branch`. */
async function switchBranch(
  router: Awaited<ReturnType<typeof testRouter>>,
  cookie: string,
  invoice: Invoice,
  fields: Record<string, string | string[]>,
) {
  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(await sendScreen(router, cookie, invoice))
  assert.ok(token, 'the send screen rendered no CSRF token')

  let body = new FormData()
  body.set('_csrf', token[1]!)
  for (let [name, value] of Object.entries(fields)) {
    for (let each of [value].flat()) body.append(name, each)
  }

  return await router.fetch(
    new Request(`http://localhost${routes.invoices.send.href({ id: invoice.id })}`, {
      body,
      headers: { cookie },
      method: 'POST',
    }),
  )
}

/*
 * `8b`, 22 Sep 2026: *„Koncept se přepnutím neztrácí — rozepsaná zpráva se drží
 * v konceptu, ne v URL… Bez toho by přepínač byl druhá past."* The switcher is a submit for
 * exactly this reason, so what it must not do is lose the words on the way.
 */
describe('switching to the record branch and back', () => {
  it('keeps the written message, and records nothing on the way', async () => {
    let { invoice, repository, router } = await anInvoice()
    let cookie = await browserWithSession(router)
    let before = await sendScreen(router, cookie, invoice)
    let openedWith = valueOf(before, 'addressedTo')
    assert.ok(openedWith, 'the send screen opened with no address')
    let trail = invoice.history.length

    let toRecord = await switchBranch(router, cookie, invoice, {
      addressedTo: openedWith,
      body: 'Dobrý den,\n\ntext, který přepnutí nesmí sníst.',
      branch: 'record',
      kind: 'invoice',
      subject: 'Upravený předmět',
      to: 'nova-adresa@external.test',
    })

    assert.equal(toRecord.status, 303)
    assert.match(toRecord.headers.get('Location') ?? '', /action=record$/)

    let record = await router
      .fetch(
        new Request(
          `http://localhost${routes.invoices.compose.href({ id: invoice.id })}?kind=invoice&action=record`,
          { headers: { cookie } },
        ),
      )
      .then((response) => response.text())
    assert.ok(record.includes('name="via"'), 'the redirect did not land in the record branch')
    /* Drawn, not carried: the message travels through this branch as hidden inputs, and what
       must not be here is the control somebody could type into. */
    assert.ok(!record.includes('<textarea'), 'the record branch still draws the message')
    assert.ok(!record.includes('Co odchází'), 'the record branch still lists what leaves')

    /*
     * The way back posts what the record branch actually renders, not what this test would like
     * it to — the draft is read once, so if that branch stopped carrying the message as hidden
     * fields, the words would be gone at exactly the moment the switcher exists to protect them.
     */
    let carried = Object.fromEntries(
      ['to', 'subject', 'body'].map((name) => [name, valueOf(record, name) ?? '']),
    )
    assert.equal(carried['subject'], 'Upravený předmět', 'the record branch drops the message')

    let backToSend = await switchBranch(router, cookie, invoice, {
      ...carried,
      addressedTo: openedWith,
      branch: 'send',
      kind: 'invoice',
    })
    assert.equal(backToSend.status, 303)

    let after = await sendScreen(router, cookie, invoice)
    assert.equal(valueOf(after, 'subject'), 'Upravený předmět')
    assert.equal(
      valueOf(after, 'body')?.replace(/\r\n/g, '\n'),
      'Dobrý den,\n\ntext, který přepnutí nesmí sníst.',
    )
    assert.equal(valueOf(after, 'to'), 'nova-adresa@external.test')

    /* Neither press was an act: two switches wrote nothing into the trail. */
    assert.equal((await repository.getInvoice(invoice.id))?.history.length, trail)
  })
})

describe('the message written before a refused send', () => {
  it('comes back into the form once the document is made again', async () => {
    let { invoice, router } = await anInvoice()
    let cookie = await browserWithSession(router)
    let before = await sendScreen(router, cookie, invoice)
    let openedWith = valueOf(before, 'addressedTo')
    let copies = [...before.matchAll(/name="copy"[^>]*value="([^"]+)"/g)].map((match) => match[1]!)
    assert.ok(openedWith, 'the send screen opened with no address')
    assert.ok(copies.length > 0, 'the fixture sends no copy, so leaving one out proves nothing')

    let response = await refile(router, cookie, invoice, {
      addressedTo: openedWith,
      body: 'Dobrý den,\n\nnapsaný text, který nesmí zmizet.',
      copy: copies.slice(1),
      kind: 'invoice',
      subject: 'Upravený předmět',
      to: 'nova-adresa@external.test',
    })
    assert.equal(response.status, 303)

    let after = await sendScreen(router, cookie, invoice)
    assert.equal(valueOf(after, 'subject'), 'Upravený předmět')
    /* A form posts a textarea's line breaks as CRLF, whatever was typed. */
    assert.equal(
      valueOf(after, 'body')?.replace(/\r\n/g, '\n'),
      'Dobrý den,\n\nnapsaný text, který nesmí zmizet.',
    )
    assert.equal(valueOf(after, 'to'), 'nova-adresa@external.test')
    assert.equal(
      valueOf(after, 'addressedTo'),
      openedWith,
      'an address typed before the repair would stop counting as an edit',
    )
    assert.ok(!after.includes(`value="${copies[0]}"`), 'an unticked copy came back')
  })

  it('is read once, so the next visit starts from the template', async () => {
    let { invoice, router } = await anInvoice()
    let cookie = await browserWithSession(router)
    let template = valueOf(await sendScreen(router, cookie, invoice), 'subject')

    let response = await refile(router, cookie, invoice, {
      kind: 'invoice',
      subject: 'Upravený předmět',
    })
    assert.equal(response.status, 303)
    await sendScreen(router, cookie, invoice)

    assert.equal(valueOf(await sendScreen(router, cookie, invoice), 'subject'), template)
  })

  it('stays out of the reminder when the invoice was being sent', async () => {
    let { invoice, router } = await anInvoice()
    let cookie = await browserWithSession(router)

    let response = await refile(router, cookie, invoice, {
      kind: 'invoice',
      subject: 'Upravený předmět',
    })
    assert.equal(response.status, 303)

    let reminder = await sendScreen(router, cookie, invoice, 'reminder')
    assert.notEqual(valueOf(reminder, 'subject'), 'Upravený předmět')
  })
})
