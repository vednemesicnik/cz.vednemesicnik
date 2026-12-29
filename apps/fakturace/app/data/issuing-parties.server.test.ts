import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { invoices, issuingParties } from './schema.generated.ts'
import { signatureDataUrl, signatureKey } from './signatures.server.ts'
import type { InvoiceRepository } from './invoice-repository.ts'
import {
  draft,
  EDITOR,
  emptyRepository,
  emptyState,
  ISSUED_BY,
  issued,
  REFERENCE,
} from './test-data.server.ts'
import { openTestStore } from './test-repository.server.ts'

const HANAS_IMAGE = new Uint8Array([1, 2, 3])
const MAREKS_IMAGE = new Uint8Array([4, 5, 6])

/**
 * The document keeps the association's own details as they stood when it was
 * written. Without this, re-rendering a two-year-old invoice would print today's
 * address, today's footer and today's signature — and stop matching the copy the
 * customer holds.
 */
describe('the issuing party is frozen onto the document', () => {
  /** Moves everything printed from our side of the page. */
  async function changeEverything(given?: InvoiceRepository) {
    let repository = given ?? (await emptyRepository())
    let settings = await repository.getSettings()

    await repository.saveSettings({
      ...settings,
      invoice: {
        ...settings.invoice,
        footer: 'Nová patička.',
        qrOnInvoice: false,
        vatNote: 'Nová věta o DPH.',
      },
      supplier: { ...settings.supplier, name: 'Přejmenovaný spolek', street: 'Nová 1' },
    })

    return repository
  }

  /*
   * The order is the whole test. Settings change *between* creating and issuing,
   * so an implementation that reads them at issue — or at render — passes a test
   * that changes them afterwards, and fails this one.
   */
  it('holds the values from creation, not from issuing', async () => {
    let repository = await emptyRepository()
    let created = await repository.createDraft(draft(), ISSUED_BY)

    await changeEverything(repository)
    let invoice = await repository.issueInvoice(created.id, EDITOR)

    assert.equal(invoice.issuer.supplier.name, 'Vedneměsíčník, z. s.')
    assert.equal(invoice.issuer.supplier.street, 'Ukázková 1')
    assert.equal(invoice.issuer.vatNote, 'Nejsme plátci DPH.')
    /*
     * The switch is frozen like the rest, and it is the one whose drift a customer
     * would see: the covering e-mail says the QR code is in the attachment, so a
     * document rendered before somebody turned the switch off must keep printing one.
     */
    assert.equal(invoice.issuer.qrOnInvoice, true)
  })

  /** Somebody who has signed in and uploaded a signature. */
  async function signedIn(
    { repository, signatures }: Awaited<ReturnType<typeof openTestStore>>,
    email: string,
    displayName: string,
    image: Uint8Array,
  ) {
    let person = await repository.recordSignIn(email, displayName, Temporal.Now.instant())
    let key = await signatures.store(image)
    await repository.savePersonSignature(person.id, { fileName: 'podpis.png', key })

    return person
  }

  /*
   * The signature is the one part of the party settled at issue rather than at
   * creation, because a signature says a named person issued this — and until it is
   * issued, nobody has. Whoever prepared the draft need not be whoever presses the
   * button, so a draft that carried one would be signed by the wrong person exactly
   * in the case the two differ.
   */
  it('signs a document with the signature of whoever issues it, and a draft with none', async () => {
    let store = await openTestStore(emptyState())
    let { repository } = store
    let hana = await signedIn(store, 'hana@vednemesicnik.test', 'Hana Vzorová', HANAS_IMAGE)
    let marek = await signedIn(store, 'marek@vednemesicnik.test', 'Marek Vzorový', MAREKS_IMAGE)

    let created = await repository.createDraft(draft(), hana.displayName)
    assert.equal(created.issuer.signature, null)

    let invoice = await repository.issueInvoice(created.id, marek)

    assert.equal(invoice.issuer.signature?.key, signatureKey(MAREKS_IMAGE))
    assert.equal(invoice.issuedBy, 'Marek Vzorový')
  })

  /*
   * The word in front of the name is settled in the same movement as the name, and for
   * the same reason: a draft prepared by one person and issued by another must not print
   * one person's grammar over the other's name.
   */
  it('stamps the word of whoever issues, over the draft it was prepared as', async () => {
    let repository = await emptyRepository()
    let eva = await repository.recordSignIn(
      'eva@vednemesicnik.test',
      'Eva Vzorová',
      Temporal.Now.instant(),
    )
    await repository.savePersonIssuerLabel(eva.id, 'Vystavila')

    let created = await repository.createDraft(draft(), 'Marek Vzorový')
    assert.equal(created.issuerLabel, 'Vystavil', 'a draft carries the plain form and prints none')

    let invoice = await repository.issueInvoice(created.id, eva)

    assert.equal(invoice.issuedBy, 'Eva Vzorová')
    assert.equal(invoice.issuerLabel, 'Vystavila')
  })

  /* A corrective document is issued outright, by whoever is putting the original right —
     so it is signed, named and worded by that person and not by whoever wrote the one it
     corrects. */
  it('words a corrective document by whoever issues it', async () => {
    let repository = await emptyRepository()
    let eva = await repository.recordSignIn(
      'eva@vednemesicnik.test',
      'Eva Vzorová',
      Temporal.Now.instant(),
    )
    await repository.savePersonIssuerLabel(eva.id, 'Vystavila')
    let { invoice } = await issued(repository)

    let correction = await repository.issueCorrection(
      invoice.id,
      {
        actKey: null,
        change: -100000,
        dueDate: null,
        issueDate: REFERENCE,
        reason: 'Sleva podle dohody',
      },
      eva,
    )

    assert.equal(correction.issuedBy, 'Eva Vzorová')
    assert.equal(correction.issuerLabel, 'Vystavila')
  })

  /* The reason it is a column on the invoice rather than a lookup: a person who marries,
     or who simply corrects a choice they made in a hurry, must not restate every document
     they have ever signed. */
  it('keeps the word an issued document was written with when the person changes it', async () => {
    let repository = await emptyRepository()
    let eva = await repository.recordSignIn(
      'eva@vednemesicnik.test',
      'Eva Vzorová',
      Temporal.Now.instant(),
    )
    await repository.savePersonIssuerLabel(eva.id, 'Vystavila')

    let invoice = await repository.issueInvoice(
      (await repository.createDraft(draft(), eva.displayName)).id,
      eva,
    )
    assert.equal(invoice.issuerLabel, 'Vystavila')

    await repository.savePersonIssuerLabel(eva.id, 'Vystavil')

    assert.equal((await repository.getInvoice(invoice.id))?.issuerLabel, 'Vystavila')
  })

  /** Nothing uploaded is a document with no signature, exactly as before anybody had one. */
  it('issues without a signature when the person has none', async () => {
    let repository = await emptyRepository()
    let { invoice } = await issued(repository)

    assert.equal(invoice.issuer.signature, null)
  })

  /*
   * The document holds the image's key and not the image. Taking the signature off Váš účet
   * must therefore leave the key on documents already issued, and removing never deletes the
   * image, or every past invoice would reprint blank.
   */
  it('keeps the signature an issued document was written with after it is removed', async () => {
    let store = await openTestStore(emptyState())
    let { repository } = store
    let hana = await signedIn(store, 'hana@vednemesicnik.test', 'Hana Vzorová', HANAS_IMAGE)

    let invoice = await repository.issueInvoice(
      (await repository.createDraft(draft(), hana.displayName)).id,
      hana,
    )
    assert.equal(invoice.issuer.signature?.key, signatureKey(HANAS_IMAGE))

    await repository.savePersonSignature(hana.id, null)

    let stored = await repository.getInvoice(invoice.id)
    assert.equal(stored?.issuer.signature?.key, signatureKey(HANAS_IMAGE))
    assert.equal((await repository.getPerson(hana.id))?.signature, null)
  })

  /*
   * Restamping copies the association's data onto open drafts, and there is nothing
   * else on a draft to copy: what a restamped draft may not gain is a signature,
   * because it is still a draft when the button is pressed.
   */
  it('leaves a restamped draft unsigned', async () => {
    let store = await openTestStore(emptyState())
    let { repository } = store
    let hana = await signedIn(store, 'hana@vednemesicnik.test', 'Hana Vzorová', HANAS_IMAGE)
    let created = await repository.createDraft(draft(), hana.displayName)

    await changeEverything(repository)
    assert.equal(await repository.restampOpenDrafts(), 1)

    let stored = await repository.getInvoice(created.id)
    assert.equal(stored?.issuer.signature, null)
    assert.equal(stored?.issuer.supplier.name, 'Přejmenovaný spolek')
  })

  it('cannot be reached through the settings object it was copied from', async () => {
    let repository = await emptyRepository()
    let invoice = await repository.createDraft(draft(), ISSUED_BY)

    invoice.issuer.supplier.name = 'Přepsáno zvenčí'

    let stored = await repository.getInvoice(invoice.id)
    assert.notEqual(stored?.issuer.supplier.name, 'Přepsáno zvenčí')
  })

  it('takes a fresh copy when an invoice is duplicated, because that is new work', async () => {
    let { invoice, repository } = await issued()
    await changeEverything(repository)

    let copy = await repository.duplicateInvoice(invoice.id, ISSUED_BY)

    assert.equal(invoice.issuer.supplier.name, 'Vedneměsíčník, z. s.')
    assert.equal(copy.issuer.supplier.name, 'Přejmenovaný spolek')
  })

  it('counts the drafts that would print something stale, and only the drafts', async () => {
    let repository = await emptyRepository()
    let { invoice } = await issued(repository)
    await repository.createDraft(draft(), ISSUED_BY)

    assert.equal(await repository.countStaleDrafts(), 0, 'nothing has changed yet')

    await changeEverything(repository)

    assert.equal(await repository.countStaleDrafts(), 1, 'the issued invoice does not count')
    assert.equal(invoice.status, 'issued')
  })

  it('restamps drafts on request, and never touches an issued document', async () => {
    let repository = await emptyRepository()
    let { invoice } = await issued(repository)
    let openDraft = await repository.createDraft(draft(), ISSUED_BY)

    await changeEverything(repository)
    assert.equal(await repository.restampOpenDrafts(), 1)

    assert.equal(
      (await repository.getInvoice(openDraft.id))?.issuer.supplier.name,
      'Přejmenovaný spolek',
    )
    assert.equal(
      (await repository.getInvoice(openDraft.id))?.issuer.qrOnInvoice,
      false,
      'a restamped draft takes the switch as it stands now',
    )
    assert.equal(
      (await repository.getInvoice(invoice.id))?.issuer.supplier.name,
      'Vedneměsíčník, z. s.',
      'an issued document is beyond reach',
    )
    assert.equal(await repository.countStaleDrafts(), 0)
  })

  it('prints the signature it was issued with after the person uploads another', async () => {
    let store = await openTestStore(emptyState())
    let { repository, signatures } = store
    let hana = await signedIn(store, 'hana@vednemesicnik.test', 'Hana Vzorová', HANAS_IMAGE)
    let { id } = await repository.createDraft(draft(), hana.displayName)
    await repository.issueInvoice(id, hana)

    let key = await signatures.store(MAREKS_IMAGE)
    await repository.savePersonSignature(hana.id, { fileName: 'novy.png', key })

    let printed = (await repository.getInvoice(id))?.issuer.signature?.key ?? ''
    assert.equal(
      await signatureDataUrl(printed, signatures),
      `data:image/png;base64,${Buffer.from(HANAS_IMAGE).toString('base64')}`,
    )
    assert.equal((await repository.getPerson(hana.id))?.signature?.key, key)
  })
})

describe('the row an issuing party is kept in', () => {
  /*
   * The table is content-addressed, so an afternoon of invoices written by one person
   * under one set of settings is one row.
   */
  it('is one for however many invoices carry the same party', async () => {
    let { database, repository } = await openTestStore(emptyState())

    for (let index = 0; index < 5; index += 1) await repository.createDraft(draft(), ISSUED_BY)

    assert.equal(await database.count(issuingParties), 1)
  })

  it('stays when the settings move, so old documents still print it', async () => {
    let { database, repository } = await openTestStore(emptyState())

    let before = await repository.createDraft(draft(), ISSUED_BY)
    let settings = await repository.getSettings()
    await repository.saveSettings({
      ...settings,
      supplier: { ...settings.supplier, street: 'Nová 1' },
    })
    let after = await repository.createDraft(draft(), ISSUED_BY)

    assert.equal((await repository.getInvoice(before.id))?.issuer.supplier.street, 'Ukázková 1')
    assert.equal((await repository.getInvoice(after.id))?.issuer.supplier.street, 'Nová 1')
    assert.equal(await database.count(issuingParties), 2)
  })

  /*
   * The key is an address other rows hold: change what goes into it and every stored invoice
   * points at a row that does not exist. Every value below is mixed into it, so changing one
   * here moves the pin with it.
   */
  it('has the key it has always had', async () => {
    let { database, repository } = await openTestStore(emptyState())
    let settings = await repository.getSettings()
    await repository.saveSettings({
      ...settings,
      invoice: { ...settings.invoice, footer: 'Patička.', vatNote: 'Nejsme plátci DPH.' },
      supplier: {
        accountNumber: '123456789/0800',
        city: 'Brno',
        email: 'fakturace@external.test',
        iban: 'CZ6508000000000123456789',
        ico: '12345678',
        name: 'Spolek',
        registration: 'Zapsáno u KS v Brně.',
        street: 'Ulice 1',
        web: 'external.test',
        zip: '000 05',
      },
    })
    let { invoice } = await issued(repository)

    assert.equal(
      (await database.find(invoices, invoice.id))?.issuer_hash,
      'da456e79829a74669b7a1af0bb227830cfc66733e6a6649ee44b3fbdc66eb789',
    )
  })
})
