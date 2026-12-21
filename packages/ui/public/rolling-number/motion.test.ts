import * as assert from 'remix/assert'
import { describe, it, type TestContext } from 'remix/test'

import { canMove } from './motion.ts'

type Browser = { isLessMotion?: boolean; isRegistering?: boolean; isSeen?: boolean }

/** The answers of a browser, the ones a number may move in unless the test says otherwise. */
function browser(
  testContext: TestContext,
  { isLessMotion = false, isRegistering = true, isSeen = true }: Browser = {},
): void {
  let globals = {
    CSS: isRegistering ? { registerProperty() {} } : {},
    document: { visibilityState: isSeen ? 'visible' : 'hidden' },
    matchMedia: (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)' && isLessMotion,
    }),
  }
  for (let [name, value] of Object.entries(globals)) {
    let original = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, value })
    testContext.after(() => {
      if (original === undefined) Reflect.deleteProperty(globalThis, name)
      else Object.defineProperty(globalThis, name, original)
    })
  }
}

describe('canMove', () => {
  it('lets the number move in a window that is seen', (testContext) => {
    browser(testContext)
    assert.equal(canMove(), true)
  })

  it('keeps it still for a reader who asked for less motion', (testContext) => {
    browser(testContext, { isLessMotion: true })
    assert.equal(canMove(), false)
  })

  it('keeps it still in a window nobody sees', (testContext) => {
    browser(testContext, { isSeen: false })
    assert.equal(canMove(), false)
  })

  it('keeps it still where a custom property cannot be counted', (testContext) => {
    browser(testContext, { isRegistering: false })
    assert.equal(canMove(), false)
  })
})
