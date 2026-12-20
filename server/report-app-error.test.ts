import { describe, expect, test, vi } from 'vitest'

import { createAppErrorReporter } from './report-app-error.ts'

describe('createAppErrorReporter', () => {
  test('tags the error with the app it came from', () => {
    const capture = vi.fn()
    const error = new Error('the decision e-mail was not sent')

    createAppErrorReporter({ app: 'zadosti', capture })(error, 'request')

    expect(capture).toHaveBeenCalledExactlyOnceWith(error, {
      tags: { app: 'zadosti', area: 'request' },
    })
  })

  test('captures the error tagged as Publikace and its area', () => {
    const capture = vi.fn()
    const error = new Error('the Registr was not written')

    createAppErrorReporter({ app: 'publikace', capture })(error, 'record')

    expect(capture).toHaveBeenCalledExactlyOnceWith(error, {
      tags: { app: 'publikace', area: 'record' },
    })
  })

  test('wraps a thrown value that is not an Error', () => {
    const capture = vi.fn()

    createAppErrorReporter({ app: 'publikace', capture })('busy', 'request')

    expect(capture).toHaveBeenCalledExactlyOnceWith(new Error('busy'), {
      tags: { app: 'publikace', area: 'request' },
    })
  })

  test('tags the tag and commit of the running build', () => {
    const capture = vi.fn()

    createAppErrorReporter({
      app: 'publikace',
      capture,
      commit: '7a62267',
      version: 'publikace-v1.1.1',
    })('busy', 'request')

    expect(capture).toHaveBeenCalledExactlyOnceWith(new Error('busy'), {
      tags: {
        app: 'publikace',
        area: 'request',
        commit: '7a62267',
        version: 'publikace-v1.1.1',
      },
    })
  })
})
