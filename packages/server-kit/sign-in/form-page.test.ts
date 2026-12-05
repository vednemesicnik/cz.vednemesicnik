import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { formPagePath } from './form-page.ts'

const ORIGIN = 'https://app.vednemesicnik.test'

function sentFrom(referer: string | null): Request {
  let headers = referer === null ? undefined : { Referer: referer }
  return new Request(`${ORIGIN}/admin/requests/12/decline`, { headers, method: 'POST' })
}

describe('formPagePath', () => {
  it('gives the app’s own page the form was on, with its query', () => {
    assert.equal(formPagePath(sentFrom(`${ORIGIN}/issues/7?tab=art`), ORIGIN), '/issues/7?tab=art')
    assert.equal(
      formPagePath(sentFrom(`${ORIGIN}/admin/requests/12/decline`), ORIGIN, '/admin'),
      '/admin/requests/12/decline',
    )
  })

  it('gives nothing the browser did not say or that is not the app’s', () => {
    assert.equal(formPagePath(sentFrom(null), ORIGIN), null)
    assert.equal(formPagePath(sentFrom('not a url'), ORIGIN), null)
    assert.equal(formPagePath(sentFrom('https://external.test/admin/settings'), ORIGIN), null)
    assert.equal(formPagePath(sentFrom('http://app.vednemesicnik.test/issues'), ORIGIN), null)
  })

  it('gives nothing outside the part of the app the sign-in covers', () => {
    for (let path of ['/', '/admin', '/administrators', '/admin/../request']) {
      assert.equal(formPagePath(sentFrom(`${ORIGIN}${path}`), ORIGIN, '/admin'), null, path)
    }
  })
})
