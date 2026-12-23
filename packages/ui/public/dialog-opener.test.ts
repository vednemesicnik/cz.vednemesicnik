import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import type { DialogOpener, LinkClick } from './dialog-opener.ts'
import { isPageOfApp, isFollowedHere, openerOf, readTrail, returnTarget } from './dialog-opener.ts'

const LINK = { hasDownload: false, target: '' }

/** A plain click, with `changes` on top. */
function click(changes: Partial<LinkClick> = {}): LinkClick {
  return {
    altKey: false,
    button: 0,
    ctrlKey: false,
    defaultPrevented: false,
    metaKey: false,
    shiftKey: false,
    ...changes,
  }
}

function opener(isInMenu: boolean): DialogOpener {
  return { address: 'https://app.vednemesicnik.test/newsroom/1/edit', isInMenu, windowTop: 640 }
}

describe('isFollowedHere', () => {
  it('counts a plain click', () => {
    assert.equal(isFollowedHere(click(), LINK), true)
    assert.equal(isFollowedHere(click(), { ...LINK, target: '_self' }), true)
  })

  it('leaves out a click that opens a new tab or a window, or does nothing', () => {
    for (let modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey'] as const) {
      assert.equal(isFollowedHere(click({ [modifier]: true }), LINK), false, modifier)
    }
    assert.equal(isFollowedHere(click({ button: 1 }), LINK), false)
    assert.equal(isFollowedHere(click({ defaultPrevented: true }), LINK), false)
  })

  it('leaves out a link to a new tab and a download', () => {
    assert.equal(isFollowedHere(click(), { ...LINK, target: '_blank' }), false)
    assert.equal(isFollowedHere(click(), { ...LINK, hasDownload: true }), false)
  })
})

describe('readTrail', () => {
  it('reads what was stored', () => {
    let trail = { closing: { isKeyboard: true }, isLedOn: true, opener: opener(true) }
    assert.deepEqual(readTrail(JSON.stringify(trail)), trail)
  })

  it('takes a missing or a foreign value for no trail', () => {
    for (let stored of [null, '', 'null', '{', '{}']) {
      assert.deepEqual(
        readTrail(stored),
        { closing: null, isLedOn: false, opener: null },
        String(stored),
      )
    }
  })
})

describe('isPageOfApp', () => {
  let here = 'https://app.vednemesicnik.test/newsroom?page=2'

  it('counts another path and another query', () => {
    assert.equal(isPageOfApp('/newsroom/1/edit?page=2', here), true)
    assert.equal(isPageOfApp('/newsroom?page=3', here), true)
  })

  it('counts the page’s own address, tried again after it failed to open', () => {
    assert.equal(isPageOfApp(here, here), true)
  })

  it('leaves out a place on the page, another site and an address of no page', () => {
    for (let address of ['#main', 'https://external.test/', 'mailto:a@external.test']) {
      assert.equal(isPageOfApp(address, here), false, address)
    }
  })
})

describe('openerOf', () => {
  let origin = 'https://app.vednemesicnik.test'
  let left = { closing: null, isLedOn: false, opener: opener(false) }

  it('keeps the opener on the dialog’s own page, whatever its query', () => {
    assert.deepEqual(openerOf(left, `${origin}/newsroom/1/edit?q=eva`), opener(false))
  })

  it('keeps it after a step to another address, and drops it without one', () => {
    let here = `${origin}/newsroom/1/save`
    assert.deepEqual(openerOf({ ...left, isLedOn: true }, here), opener(false))
    assert.equal(openerOf(left, here), null)
  })
})

describe('returnTarget', () => {
  let name = { isInMenu: false, target: 'name' }
  let menu = { isInMenu: true, target: 'menu' }

  it('goes back to the one of two that opened the dialog', () => {
    assert.equal(returnTarget(opener(false), [name, menu]), 'name')
    assert.equal(returnTarget(opener(true), [name, menu]), 'menu')
  })

  it('takes the other one when that is gone', () => {
    assert.equal(returnTarget(opener(true), [name]), 'name')
    assert.equal(returnTarget(opener(false), [menu]), 'menu')
  })

  it('passes over a copy that is out of sight', () => {
    let hidden = { isInMenu: false, target: null }
    assert.equal(returnTarget(opener(false), [hidden, name, menu]), 'name')
  })

  it('finds nothing when no control leads there', () => {
    assert.equal(returnTarget(opener(false), []), null)
    assert.equal(returnTarget(opener(false), [{ isInMenu: false, target: null }]), null)
  })
})
