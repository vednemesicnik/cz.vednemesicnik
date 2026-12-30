import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createHash } from 'node:crypto'
import { describe, it } from 'remix/test'

import { createSeedSettings, createSeedState } from '../../data/fixtures.server.ts'
import type { DocumentVersion } from '../../domain/document-version.ts'
import type { Invoice, InvoiceEvent } from '../../domain/invoice.ts'
import type { InvoiceMessage as ComposedMessage } from '../../domain/invoice-email.ts'
import type { Copy } from '../../domain/invoice-recipients.ts'
import type { FetchedPdf, InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { InvoiceMessage, MailSend } from '../../gas/mail-send.server.ts'
import { gasFailure } from '../../gas/signed-request.server.ts'
import { deliverInvoice, deliveryKey } from './invoice-delivery.ts'

/*
 * The stub's bytes and the hash the version was filed with, kept in step by computing the
 * second from the first. They used to be unrelated — the version was cast into existence
 * with no `sha256` at all — which was invisible until the send path started checking that
 * what comes back from Drive is what was filed.
 */
const A_PDF = 'JVBERi0='
const A_SHA256 = createHash('sha256').update(Buffer.from(A_PDF, 'base64')).digest('hex')

const A_VERSION = { fileId: 'drive-1', sha256: A_SHA256, versionNumber: 1 } as DocumentVersion

function anInvoice(overrides: Partial<Invoice> = {}): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return { ...issued, history: [], reminders: 0, versions: [A_VERSION], ...overrides }
}

function aMessage(overrides: Partial<ComposedMessage> = {}): ComposedMessage {
  return {
    body: 'Dobrý den, posíláme fakturu.',
    subject: 'Faktura 20260014 — Vedneměsíčník, z. s.',
    title: 'Faktura 20260014',
    to: 'ucetni@skolka9.external.test',
    ...overrides,
  }
}

/** Records what it was asked to send, and answers however the test wants. */
function aMail(answer?: ReturnType<typeof gasFailure>) {
  let sent: InvoiceMessage[] = []

  let mail: MailSend = {
    async send(message) {
      sent.push(message)
      return answer ?? { ok: true }
    },
  }

  return { mail, sent }
}

function aPdf(answer?: ReturnType<typeof gasFailure>) {
  let asked: string[] = []

  let pdf: InvoicePdf = {
    async fetchPdf(fileId) {
      asked.push(fileId)
      return (
        answer ??
        ({
          bytes: A_PDF,
          fileId,
          fileUrl: 'https://drive.example/1',
          /* Suffixed the way the filing script suffixes a second render, and deliberately
             not what the envelope should carry — see `attachmentName`. */
          name: 'faktura-20260014-verze-2.pdf',
          ok: true,
          /* The far end's own hash, deliberately not what the check reads — see
             `matchesFiledDocument`. Left wrong so a check that trusted it would fail. */
          sha256: 'a'.repeat(64),
        } as { ok: true } & FetchedPdf)
      )
    },
    async render() {
      throw new Error('not used here')
    },
  }

  return { asked, pdf }
}

function deliver(overrides: Parameters<typeof deliverInvoice>[0]) {
  return deliverInvoice(overrides)
}

describe('delivering an invoice by e-mail', () => {
  it('attaches the filed document and sends it to the customer', async () => {
    let { mail, sent } = aMail()
    let { asked, pdf } = aPdf()

    await deliver({
      composed: aMessage(),
      copies: [],
      invoice: anInvoice(),
      isReminder: false,
      mail,
      origin: 'http://localhost',
      pdf,
      settings: createSeedSettings(),
    })

    assert.deepEqual(asked, ['drive-1'], 'the current version is what it fetched')
    assert.equal(sent.length, 1)
    assert.equal(sent[0]?.to, 'ucetni@skolka9.external.test')
    assert.equal(sent[0]?.subject, 'Faktura 20260014 — Vedneměsíčník, z. s.')
    /* Named after the document, so the version the script put in the file name does not
       travel to the customer. Read off the invoice rather than written out: the composed
       message above is a hand-made fixture and names a different document than the one being
       sent, which stayed invisible while this name came from Drive. */
    assert.equal(sent[0]?.attachment?.name, `faktura-${anInvoice().number}.pdf`)
    assert.equal(sent[0]?.attachment?.bytes, 'JVBERi0=')
  })

  /*
   * A corrective document that could be delivered only in the second of
   * its own creation was a dead end, and the customer never got the dobropis. Nothing here is
   * special-cased — it goes out the same way, and the attachment names the kind of document it
   * is (`7i`, *opravny-doklad-ODD20260003.pdf*).
   */
  it('delivers a corrective document, named as one', async () => {
    let { mail, sent } = aMail()
    let { asked, pdf } = aPdf()
    let correction = anInvoice({
      corrects: { id: 'i1', number: '20260014' },
      number: 'ODD20260003',
      series: 'correction',
    })

    await deliver({
      composed: aMessage(),
      copies: [],
      invoice: correction,
      isReminder: false,
      mail,
      origin: 'http://localhost',
      pdf,
      settings: createSeedSettings(),
    })

    assert.deepEqual(asked, ['drive-1'], 'the filed corrective document is what it fetched')
    assert.equal(sent[0]?.attachment?.name, 'opravny-doklad-ODD20260003.pdf')
  })

  it('sends the copy address as cc rather than as a second recipient', async () => {
    let { mail, sent } = aMail()

    await deliver({
      composed: aMessage(),
      copies: [{ address: 'reditel@skolka9.external.test', source: 'customer' }] as Copy[],
      invoice: anInvoice(),
      isReminder: false,
      mail,
      origin: 'http://localhost',
      settings: createSeedSettings(),
      pdf: aPdf().pdf,
    })

    assert.equal(sent[0]?.to, 'ucetni@skolka9.external.test')
    assert.equal(sent[0]?.cc, 'reditel@skolka9.external.test')
  })

  /* Nothing is fetched or sent, because there is nowhere to send it. */
  it('refuses without a recipient, before touching either service', async () => {
    let { mail, sent } = aMail()
    let { asked, pdf } = aPdf()

    await assert.rejects(
      deliver({
        composed: aMessage({ to: '' }),
        copies: [],
        invoice: anInvoice(),
        isReminder: false,
        mail,
        origin: 'http://localhost',
        pdf,
        settings: createSeedSettings(),
      }),
      /nemá e‑mailovou adresu/,
    )

    assert.deepEqual(asked, [])
    assert.deepEqual(sent, [])
  })

  /*
   * An invoice e-mail with no invoice in it is worse than none: the customer has been
   * asked to pay and given nothing to pay from, and the history would say it was sent.
   */
  it('refuses when no document has been filed', async () => {
    let { mail, sent } = aMail()

    await assert.rejects(
      deliver({
        composed: aMessage(),
        copies: [],
        invoice: anInvoice({ versions: [] }),
        isReminder: false,
        mail,
        origin: 'http://localhost',
        settings: createSeedSettings(),
        pdf: aPdf().pdf,
      }),
      /nemá uložené PDF/,
    )

    assert.deepEqual(sent, [], 'nothing went out')
  })

  /*
   * The second check, and the only one taken at the bytes that actually leave. Filing
   * recorded a hash and nothing had ever read it back, so a file replaced or truncated on
   * Drive after issuing would have been attached without a word. Refusing rather than
   * warning: a send cannot be taken back.
   */
  it('does not send a document that is no longer the one that was filed', async () => {
    let { mail, sent } = aMail()
    let replaced = { ...A_VERSION, sha256: 'b'.repeat(64) } as DocumentVersion

    await assert.rejects(
      deliver({
        composed: aMessage(),
        copies: [],
        invoice: anInvoice({ versions: [replaced] }),
        isReminder: false,
        mail,
        origin: 'http://localhost',
        settings: createSeedSettings(),
        pdf: aPdf().pdf,
      }),
      /uložené PDF faktury 20250004 není to, které bylo vystaveno/,
    )

    assert.deepEqual(sent, [], 'a document that failed the check was attached anyway')
  })

  it('does not send when the attachment cannot be read', async () => {
    let { mail, sent } = aMail()

    await assert.rejects(
      deliver({
        composed: aMessage(),
        copies: [],
        invoice: anInvoice(),
        isReminder: false,
        mail,
        origin: 'http://localhost',
        settings: createSeedSettings(),
        pdf: aPdf(gasFailure('not_found')).pdf,
      }),
      /Přílohu se nepodařilo načíst/,
    )

    assert.deepEqual(sent, [])
  })

  /* The service's own sentence reaches the person; the caller must not record a send. */
  it('surfaces a refusal from the mail service', async () => {
    await assert.rejects(
      deliver({
        composed: aMessage(),
        copies: [],
        invoice: anInvoice(),
        isReminder: false,
        mail: aMail(gasFailure('invalid_recipient')).mail,
        origin: 'http://localhost',
        pdf: aPdf().pdf,
        settings: createSeedSettings(),
      }),
      /adresa příjemce není platná/,
    )
  })
})

describe('the key one send goes under', () => {
  const sentEvent = { kind: 'sent' } as InvoiceEvent

  /* Two submits of one form see the same history, so a double-click cannot mail twice. */
  it('is the same for a repeat of one send', () => {
    let invoice = anInvoice()

    assert.equal(deliveryKey(invoice, false, 1), deliveryKey(invoice, false, 1))
  })

  /* `7a`: "Odeslat znovu je samostatná akce" — and both must reach the customer. */
  it('changes once the first send has been written down', () => {
    let first = anInvoice()
    let after = anInvoice({ history: [sentEvent] })

    assert.notEqual(deliveryKey(first, false, 1), deliveryKey(after, false, 1))
  })

  /* `5c`: version 2 goes to somebody who already holds version 1. */
  it('changes with the document version', () => {
    let invoice = anInvoice()

    assert.notEqual(deliveryKey(invoice, false, 1), deliveryKey(invoice, false, 2))
  })

  it('tells a reminder apart from the send it chases', () => {
    let invoice = anInvoice()

    assert.notEqual(deliveryKey(invoice, true, 1), deliveryKey(invoice, false, 1))
  })

  it('changes with each reminder already sent', () => {
    assert.notEqual(
      deliveryKey(anInvoice({ reminders: 0 }), true, 1),
      deliveryKey(anInvoice({ reminders: 1 }), true, 1),
    )
  })
})
