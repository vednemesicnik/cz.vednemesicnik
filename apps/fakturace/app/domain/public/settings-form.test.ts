import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedSettings } from '../../data/fixtures.server.ts'
import {
  applyEmailForm,
  isPng,
  MAX_SIGNATURE_BYTES,
  readEmailForm,
  readInvoicingForm,
  readOrganizationForm,
  readSignatureUpload,
  SIGNATURE_REFUSED,
  toSettingsFormValues,
  validateInvoicingForm,
  validateOrganizationForm,
} from './settings-form.ts'

const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function formOf(entries: Record<string, string>): URLSearchParams {
  return new URLSearchParams(entries)
}

function organizationForm(overrides: Record<string, string> = {}) {
  return formOf({
    'invoice.vatNote': 'Nejsme plátci DPH.',
    'supplier.name': 'Vedneměsíčník, z. s.',
    ...overrides,
  })
}

function invoicingForm(overrides: Record<string, string> = {}) {
  return formOf({
    'invoice.dueDays': '14',
    'invoice.footer': 'Děkujeme.',
    'supplier.iban': 'CZ3303000000000123456789',
    ...overrides,
  })
}

describe('reading one section of the settings', () => {
  let current = createSeedSettings()

  it('reads the dotted field names', () => {
    let values = readOrganizationForm(
      organizationForm({ 'supplier.city': 'Praha 5', 'supplier.ico': '10000000' }),
      current,
    )

    assert.equal(values.supplier.name, 'Vedneměsíčník, z. s.')
    assert.equal(values.supplier.city, 'Praha 5')
  })

  it('trims what it is given', () => {
    let values = readOrganizationForm(organizationForm({ 'supplier.name': '  Spolek  ' }), current)

    assert.equal(values.supplier.name, 'Spolek')
  })

  /*
   * The bug the whole split could have introduced. A section posts only its own fields, and
   * an absent field parses as the empty string — so a read that started from nothing would
   * have Fakturace quietly announcing that the association has no name.
   */
  it('leaves the fields this section never showed exactly as they are stored', () => {
    let values = readInvoicingForm(invoicingForm(), current)

    assert.equal(values.supplier.name, current.supplier.name)
    assert.equal(values.invoice.emailTemplate, current.invoice.emailTemplate)
    assert.equal(values.invoice.vatNote, current.invoice.vatNote)
  })
})

describe('validating Údaje spolku', () => {
  let current = createSeedSettings()

  it('accepts a complete form', () => {
    let result = validateOrganizationForm(readOrganizationForm(organizationForm(), current), [])

    assert.equal(result.ok, true)
    assert.equal(result.ok && result.change(current).supplier.name, 'Vedneměsíčník, z. s.')
  })

  it('requires a supplier name', () => {
    let result = validateOrganizationForm(
      readOrganizationForm(organizationForm({ 'supplier.name': '' }), current),
      [],
    )

    assert.equal(result.ok, false)
    assert.equal(result.ok === false && result.errors.supplier.name, 'Vyplňte název dodavatele.')
  })

  it('rejects a malformed e-mail but allows an empty one', () => {
    let bad = validateOrganizationForm(
      readOrganizationForm(organizationForm({ 'supplier.email': 'nope' }), current),
      [],
    )
    assert.equal(bad.ok, false)

    let empty = validateOrganizationForm(
      readOrganizationForm(organizationForm({ 'supplier.email': '' }), current),
      [],
    )
    assert.equal(empty.ok, true)
  })

  /* The VAT mode is a sentence on the screen; the note beside it is the only part of it
     anybody can change, and it prints on the document. */
  it('saves the VAT note beside the address it belongs to', () => {
    let result = validateOrganizationForm(
      readOrganizationForm(organizationForm({ 'invoice.vatNote': 'Neplátce DPH.' }), current),
      [],
    )

    assert.equal(result.ok, true)
    assert.equal(result.ok && result.change(current).invoice.vatNote, 'Neplátce DPH.')
  })

  it('names the person the picker chose', () => {
    let result = validateOrganizationForm(
      readOrganizationForm(organizationForm({ signingPersonId: 'a1' }), current),
      ['a1', 'a2'],
    )

    assert.equal(result.ok, true)
    assert.equal(result.ok && result.change(current).signingPersonId, 'a1')
  })

  /* *Zatím nikdo* is a real choice, not the absence of one — an appointment has to be
     revocable or the field only ever ratchets. */
  it('takes the appointment back when nobody is chosen', () => {
    let appointed = { ...current, signingPersonId: 'a1' }

    let result = validateOrganizationForm(
      readOrganizationForm(organizationForm({ signingPersonId: '' }), appointed),
      ['a1'],
    )

    assert.equal(result.ok, true)
    assert.equal(result.ok && result.change(appointed).signingPersonId, null)
  })

  /* A `<select>` is a suggestion: what may be stored is what the picker was drawn from. */
  it('stores nobody when the posted person is not one the app knows', () => {
    let result = validateOrganizationForm(
      readOrganizationForm(organizationForm({ signingPersonId: 'a9' }), current),
      ['a1'],
    )

    assert.equal(result.ok, true)
    assert.equal(result.ok && result.change(current).signingPersonId, null)
  })

  it('round-trips through toSettingsFormValues', () => {
    let result = validateOrganizationForm(toSettingsFormValues(current), [])

    assert.equal(result.ok, true)
    assert.deepEqual(result.ok && result.change(current).supplier, current.supplier)
  })
})

describe('validating Fakturace', () => {
  let current = createSeedSettings()

  describe('IBAN', () => {
    it('is required, because the QR payment is built from it', () => {
      let result = validateInvoicingForm(
        readInvoicingForm(invoicingForm({ 'supplier.iban': '' }), current),
      )

      assert.equal(result.ok, false)
      assert.match(String(result.ok === false && result.errors.supplier.iban), /Vyplňte IBAN/)
    })

    it('must be a Czech IBAN', () => {
      for (let iban of ['CZ123', 'SK3303000000000123456789', 'CZ330300000000012345678X']) {
        let result = validateInvoicingForm(
          readInvoicingForm(invoicingForm({ 'supplier.iban': iban }), current),
        )
        assert.equal(result.ok, false, `expected ${iban} to be rejected`)
      }
    })

    /* An IBAN copied off a bank statement almost always arrives in groups of four. */
    it('accepts one written with spaces and stores it without', () => {
      let result = validateInvoicingForm(
        readInvoicingForm(
          invoicingForm({ 'supplier.iban': 'CZ33 0300 0000 0001 2345 6789' }),
          current,
        ),
      )

      assert.equal(result.ok, true)
      assert.equal(result.ok && result.change(current).supplier.iban, 'CZ3303000000000123456789')
    })
  })

  it('rejects a non-positive payment term', () => {
    for (let dueDays of ['0', '-5', '', 'čtrnáct', '1.5']) {
      let result = validateInvoicingForm(
        readInvoicingForm(invoicingForm({ 'invoice.dueDays': dueDays }), current),
      )
      assert.equal(result.ok, false, `expected ${JSON.stringify(dueDays)} to be rejected`)
    }
  })

  /*
   * QR platba is not on this form — it stands below the button and posts through
   * `preference`. A save that read it off the submission would turn it off every time
   * somebody edited an IBAN.
   */
  it('leaves QR platba exactly where the preference left it', () => {
    for (let qrOnInvoice of [true, false]) {
      let stored = { ...current, invoice: { ...current.invoice, qrOnInvoice } }
      let result = validateInvoicingForm(readInvoicingForm(invoicingForm(), stored))

      assert.equal(result.ok, true)
      assert.equal(result.ok && result.change(stored).invoice.qrOnInvoice, qrOnInvoice)
    }
  })
})

describe('a section saved over settings somebody changed meanwhile', () => {
  let read = createSeedSettings()

  it('keeps the bank account and the units under Údaje spolku', () => {
    let stored = {
      ...read,
      supplier: { ...read.supplier, iban: 'CZ4403000000000987654321' },
      units: ['výtisk'],
    }
    let result = validateOrganizationForm(readOrganizationForm(organizationForm(), read), [])

    assert.ok(result.ok)
    let { supplier, units } = result.change(stored)
    assert.equal(supplier.name, 'Vedneměsíčník, z. s.')
    assert.equal(supplier.iban, 'CZ4403000000000987654321')
    assert.deepEqual(units, ['výtisk'])
  })

  it('keeps the name, the signer and the texts of e-mails under Fakturace', () => {
    let stored = {
      ...read,
      invoice: { ...read.invoice, emailTemplate: 'Jiný text' },
      signingPersonId: 'somebody',
      supplier: { ...read.supplier, name: 'Jiný spolek' },
    }
    let result = validateInvoicingForm(readInvoicingForm(invoicingForm(), read))

    assert.ok(result.ok)
    let changed = result.change(stored)
    assert.equal(changed.supplier.iban, 'CZ3303000000000123456789')
    assert.equal(changed.supplier.name, 'Jiný spolek')
    assert.equal(changed.signingPersonId, 'somebody')
    assert.equal(changed.invoice.emailTemplate, 'Jiný text')
  })
})

describe('applying E-maily', () => {
  let current = createSeedSettings()

  it('folds both texts in and touches nothing else', () => {
    let next = applyEmailForm(
      readEmailForm(
        formOf({
          'invoice.emailTemplate': 'Dobrý den, posíláme fakturu {cislo}.',
          'invoice.reminderTemplate': 'Dobrý den, faktura {cislo} je po splatnosti.',
        }),
        current,
      ),
      current,
    )

    assert.equal(next.invoice.emailTemplate, 'Dobrý den, posíláme fakturu {cislo}.')
    assert.equal(next.invoice.reminderTemplate, 'Dobrý den, faktura {cislo} je po splatnosti.')
    assert.deepEqual(next.supplier, current.supplier)
    assert.equal(next.invoice.dueDays, current.invoice.dueDays)
  })

  /* Nothing here can be wrong: a template the association wants empty is one it is entitled
     to have empty, so an empty submission stores empty rather than erroring. */
  it('accepts an empty template', () => {
    let next = applyEmailForm(
      readEmailForm(formOf({ 'invoice.emailTemplate': '' }), current),
      current,
    )

    assert.equal(next.invoice.emailTemplate, '')
  })
})

describe('signature upload', () => {
  it('identifies a PNG by its magic bytes', () => {
    assert.equal(isPng(PNG_HEADER), true)
    assert.equal(isPng(new Uint8Array([0x47, 0x49, 0x46, 0x38])), false)
    assert.equal(isPng(new Uint8Array([])), false)
  })

  /*
   * The browser-declared MIME type is trivially spoofed, so content decides. A
   * GIF renamed to .png and sent as image/png must not get through.
   */
  it('rejects a file that only claims to be a PNG', () => {
    let gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x00, 0x00, 0x00])
    let result = readSignatureUpload(gif)

    assert.equal(result.ok, false)
    assert.equal(result.ok === false && result.error, SIGNATURE_REFUSED)
  })

  it('rejects an empty file', () => {
    let result = readSignatureUpload(new Uint8Array([]))

    assert.equal(result.ok, false)
    assert.match(String(result.ok === false && result.error), /Vyberte soubor/)
  })

  it('rejects anything over 500 kB', () => {
    let tooBig = new Uint8Array(MAX_SIGNATURE_BYTES + 1)
    tooBig.set(PNG_HEADER)

    let result = readSignatureUpload(tooBig)

    assert.equal(result.ok, false)
    assert.equal(result.ok === false && result.error, SIGNATURE_REFUSED)
  })

  /* All this decides is whether the bytes may be stored — where they go is `storeSignature`'s
     to answer, so what comes back is what came in. */
  it('hands a valid PNG back untouched', () => {
    let result = readSignatureUpload(PNG_HEADER)

    assert.equal(result.ok, true)
    assert.deepEqual(result.ok && result.bytes, PNG_HEADER)
  })
})
