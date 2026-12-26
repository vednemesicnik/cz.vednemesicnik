import * as assert from 'remix/assert'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createCopying } from './copying.ts'

const ACCOUNT = 'https://zadosti.vednemesicnik.test/form/account'
const MEMBERSHIP = 'https://zadosti.vednemesicnik.test/form/membership'

const GLOBALS = ['document', 'navigator', 'window'] as const

describe('createCopying', () => {
  let isRefused = false
  let copied: string[] = []
  let page = new EventTarget()
  let island = new AbortController()
  let originals: (PropertyDescriptor | undefined)[] = []

  function copyingOf(shown: { value: string }) {
    return createCopying(
      { queueTask() {}, signal: island.signal, update: async () => island.signal },
      { button: () => null, shown: () => null, value: () => shown.value },
    )
  }

  beforeEach(() => {
    isRefused = false
    copied = []
    page = new EventTarget()
    island = new AbortController()
    originals = GLOBALS.map((name) => Object.getOwnPropertyDescriptor(globalThis, name))
    let clipboard = {
      async writeText(text: string) {
        if (isRefused) throw new Error('refused')
        copied.push(text)
      },
    }
    let fakes = {
      document: page,
      navigator: { clipboard },
      window: { matchMedia: () => ({ matches: true }) },
    }
    for (let name of GLOBALS) {
      Object.defineProperty(globalThis, name, { configurable: true, value: fakes[name] })
    }
  })

  afterEach(() => {
    island.abort()
    for (let [index, name] of GLOBALS.entries()) {
      let original = originals[index]
      if (original === undefined) Reflect.deleteProperty(globalThis, name)
      else Object.defineProperty(globalThis, name, original)
    }
  })

  it('says that the value was copied, for two seconds', async (context) => {
    let timers = context.useFakeTimers()
    let copying = copyingOf({ value: ACCOUNT })
    await copying.copy()
    assert.deepEqual(copied, [ACCOUNT])
    assert.equal(copying.status(), 'copied')
    timers.advance(1999)
    assert.equal(copying.status(), 'copied')
    timers.advance(1)
    assert.equal(copying.status(), 'idle')
  })

  it('says that the clipboard refused until the person copies by hand', async () => {
    isRefused = true
    let copying = copyingOf({ value: ACCOUNT })
    await copying.copy()
    assert.equal(copying.status(), 'fine')
    page.dispatchEvent(new Event('copy'))
    assert.equal(copying.status(), 'idle')
  })

  it('starts idle for another value in the same place, copied or refused', async () => {
    for (let refuses of [false, true]) {
      isRefused = refuses
      let shown = { value: ACCOUNT }
      let copying = copyingOf(shown)
      await copying.copy()
      shown.value = MEMBERSHIP
      assert.equal(copying.status(), 'idle')
    }
  })
})
