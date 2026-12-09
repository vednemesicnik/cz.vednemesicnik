import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import type { DialogKey } from './component.tsx'
import { isDialogEscape } from './component.tsx'

/** A plain press of `key`, with `changes` on top. */
function press(key: string, changes: Partial<DialogKey> = {}): DialogKey {
  return {
    altKey: false,
    ctrlKey: false,
    defaultPrevented: false,
    isComposing: false,
    key,
    metaKey: false,
    repeat: false,
    shiftKey: false,
    ...changes,
  }
}

describe('isDialogEscape', () => {
  it('closes on a plain Esc', () => {
    assert.equal(isDialogEscape(press('Escape')), true)
  })

  it('leaves every other key alone', () => {
    assert.equal(isDialogEscape(press('Enter')), false)
    assert.equal(isDialogEscape(press('Esc')), false)
  })

  it('leaves an Esc a part of the dialog took for itself', () => {
    assert.equal(isDialogEscape(press('Escape', { defaultPrevented: true })), false)
  })

  it('leaves an Esc that ends a composition, or repeats while held', () => {
    assert.equal(isDialogEscape(press('Escape', { isComposing: true })), false)
    assert.equal(isDialogEscape(press('Escape', { repeat: true })), false)
  })

  it('leaves an Esc with a modifier', () => {
    for (let modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey'] as const) {
      assert.equal(isDialogEscape(press('Escape', { [modifier]: true })), false, modifier)
    }
  })
})
