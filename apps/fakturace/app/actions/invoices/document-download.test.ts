import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { attachmentDisposition, contentTypeFor } from './document-download.ts'

/**
 * Two headers, and both of them are places where a plausible shortcut is wrong.
 *
 * Hardcoding `application/pdf` reads fine until the local converter hands over the HTML
 * it deliberately wrote; a bare `filename=` reads fine until a customer's name reaches
 * the file. Neither is caught by a type, and neither is visible in the app until the
 * browser has already saved the wrong thing.
 */

describe('the type follows the bytes, not the route name', () => {
  it('names a PDF a PDF', () => {
    assert.equal(contentTypeFor('Faktura 20260014.pdf'), 'application/pdf')
  })

  /* `createLocalInvoicePdf` writes real HTML named `.html` rather than a file with the
     wrong bytes inside, and the download must not undo that at the last step. */
  it('names the HTML the local converter writes as HTML', () => {
    assert.equal(contentTypeFor('20260014.html'), 'text/html; charset=utf-8')
  })

  it('reads the extension whatever its case', () => {
    assert.equal(contentTypeFor('20260014.PDF'), 'application/pdf')
  })

  it('promises nothing about a name it does not recognise', () => {
    assert.equal(contentTypeFor('20260014'), 'application/octet-stream')
  })
})

describe('the attachment carries a name both kinds of browser can read', () => {
  it('sends the plain name and the encoded one', () => {
    let value = attachmentDisposition('20260014.pdf')

    assert.equal(value, "attachment; filename=20260014.pdf; filename*=UTF-8''20260014.pdf")
  })

  /*
   * The one RFC 6266 is strict about: `filename*` must not be quoted. `ContentDisposition`
   * quotes a value only when it holds `"`, `;` or a space, and percent-encoding leaves
   * none of the three — so the splat goes out bare even when the plain name is quoted.
   */
  it('quotes the plain name with a space in it and leaves the encoded one bare', () => {
    let value = attachmentDisposition('Faktura 20260014.pdf')

    assert.ok(value.includes('filename="Faktura 20260014.pdf"'), value)
    assert.ok(value.includes("filename*=UTF-8''Faktura%2020260014.pdf"), value)
  })

  it('survives a name with diacritics', () => {
    let value = attachmentDisposition('Příkladná.pdf')

    assert.ok(value.includes("filename*=UTF-8''P%C5%99%C3%ADkladn%C3%A1.pdf"), value)
  })
})
