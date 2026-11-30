import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { delayLeft, endsOwnWait, failureOf, isRepeat, WAIT_DELAY_MS } from './page-change.ts'

const ORIGIN = 'https://publikace.vednemesicnik.test'

function link(path: string) {
  return { form: null, method: 'get', submitter: null, to: `${ORIGIN}${path}` }
}

describe('isRepeat', () => {
  it('takes the same address as a repeat, and another query as another page', () => {
    assert.equal(isRepeat(link('/issues/VDM_2003_1'), link('/issues/VDM_2003_1')), true)
    assert.equal(isRepeat(link('/issues/VDM_2003_1'), link('/issues/VDM_2003_1#articles')), true)
    assert.equal(isRepeat(link('/?state=open'), link('/?state=all')), false)
    assert.equal(isRepeat(link('/'), link('/review')), false)
  })

  it('takes a write as a repeat only from the same form and the same button', () => {
    let form = {}
    let button = {}
    let write = {
      form,
      method: 'post',
      submitter: button,
      to: `${ORIGIN}/review/batches/1/consent`,
    }

    assert.equal(isRepeat(write, { ...write }), true)
    assert.equal(isRepeat(write, { ...write, submitter: {} }), false)
    assert.equal(isRepeat(write, { ...write, form: {} }), false)
    assert.equal(isRepeat(write, { ...write, form: null }), false)
  })

  it('never takes a write and a link for each other', () => {
    let form = {}
    let write = { form, method: 'post', submitter: null, to: `${ORIGIN}/sign-out` }

    assert.equal(isRepeat(write, link('/sign-out')), false)
    assert.equal(isRepeat(link('/sign-out'), write), false)
  })
})

describe('failureOf', () => {
  let fromUrl = `${ORIGIN}/issues/VDM_2003_1`

  it('offers to try a page again', () => {
    assert.deepEqual(failureOf({ fromUrl, method: 'get', returnHref: null }), { kind: 'page' })
  })

  it('sends a write back to the page it came from', () => {
    assert.deepEqual(failureOf({ fromUrl, method: 'post', returnHref: null }), {
      href: fromUrl,
      kind: 'write',
    })
  })

  it('offers no page for a write that names none where none is known', () => {
    assert.deepEqual(failureOf({ fromUrl: null, method: 'post', returnHref: null }), {
      href: null,
      kind: 'write',
    })
  })

  it("sends a dialog's write to where its Zrušit leads", () => {
    assert.deepEqual(failureOf({ fromUrl, method: 'post', returnHref: '/proofreading' }), {
      href: '/proofreading',
      kind: 'write',
    })
  })
})

describe('endsOwnWait', () => {
  let form = {}

  it("keeps the wait through the form's own submission", () => {
    assert.equal(endsOwnWait({ element: form, frameTarget: undefined }, form), false)
  })

  it('ends it for a link, a step in the history and another form', () => {
    assert.equal(endsOwnWait({ element: {}, frameTarget: undefined }, form), true)
    assert.equal(endsOwnWait({ element: null, frameTarget: undefined }, form), true)
  })

  it('ends it for any change while the form is not yet known', () => {
    assert.equal(endsOwnWait({ element: null, frameTarget: undefined }, null), true)
  })

  it('keeps it through a change inside a named frame', () => {
    assert.equal(endsOwnWait({ element: {}, frameTarget: 'preview' }, form), false)
  })
})

describe('delayLeft', () => {
  it('counts from the first click and never goes below nothing', () => {
    assert.equal(delayLeft(1000, 1000), WAIT_DELAY_MS)
    assert.equal(delayLeft(1000, 1200), WAIT_DELAY_MS - 200)
    assert.equal(delayLeft(1000, 2000), 0)
  })
})
