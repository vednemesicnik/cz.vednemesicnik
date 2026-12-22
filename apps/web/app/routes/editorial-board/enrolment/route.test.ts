import { describe, expect, test } from 'vitest'

import { loader } from './route'

const redirectOf = (address: string) => {
  try {
    loader({ url: new URL(address) } as Parameters<typeof loader>[0])
  } catch (response) {
    return response as Response
  }

  throw new Error('The loader did not redirect.')
}

describe('the address on the leaflet', () => {
  test('leads to the form in Žádosti for good', () => {
    const response = redirectOf('https://test.local/editorial-board/enrolment')

    expect(response.status).toBe(301)
    expect(response.headers.get('Location')).toBe(
      'https://zadosti.vednemesicnik.cz/form/enrolment',
    )
  })
})
