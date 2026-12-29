import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { attachmentDisposition } from './document-download.ts'

/**
 * A bare `filename=` reads fine until a customer's name reaches the file, and nothing shows it in
 * the app until the browser has already saved the wrong thing.
 */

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
