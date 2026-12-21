import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { isErrorPageShown } from './resolve-page.ts'

describe('isErrorPageShown', () => {
  let opened = { isErrorPage: true, isFailureSaid: true, isNavigation: true, method: undefined }

  it('shows the error page to somebody opening a page', () => {
    assert.equal(isErrorPageShown(opened), true)
    assert.equal(isErrorPageShown({ ...opened, method: 'GET' }), true)
  })

  it('leaves a failed send to the page that says it', () => {
    assert.equal(isErrorPageShown({ ...opened, method: 'post' }), false)
  })

  it('shows the error page after a failed send nothing on the page says', () => {
    assert.equal(isErrorPageShown({ ...opened, isFailureSaid: false, method: 'post' }), true)
  })

  it('keeps the page being read when a reload in the background fails', () => {
    assert.equal(isErrorPageShown({ ...opened, isNavigation: false }), false)
  })

  it("never shows a proxy's page", () => {
    assert.equal(isErrorPageShown({ ...opened, isErrorPage: false }), false)
  })
})
