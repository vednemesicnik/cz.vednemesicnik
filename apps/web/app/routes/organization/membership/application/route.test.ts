import { describe, expect, test } from 'vitest'

import { action, loader } from './route'

const redirectOf = (handler: typeof loader | typeof action) => {
  try {
    handler({
      url: new URL('https://test.local/organization/membership/application'),
    } as Parameters<typeof loader>[0] & Parameters<typeof action>[0])
  } catch (response) {
    return response as Response
  }

  throw new Error('The handler did not redirect.')
}

describe('the address of the membership application', () => {
  test.each([
    ['a visit', loader],
    ['a form left open', action],
  ])('%s leads to the form in Žádosti for good', (_, handler) => {
    const response = redirectOf(handler)

    expect(response.status).toBe(301)
    expect(response.headers.get('Location')).toBe(
      'https://zadosti.vednemesicnik.cz/form/membership',
    )
  })
})
