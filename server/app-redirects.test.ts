import { describe, expect, test } from 'vitest'

import { APP_REDIRECTS, redirectFromOldHost } from './app-redirects.ts'

describe('redirectFromOldHost', () => {
  test('sends Účty’s old address to Žádosti with the path and the query', () => {
    const response = redirectFromOldHost(
      new Request('https://ucty.vednemesicnik.cz/?from=schuzky&x=%C5%BE'),
      APP_REDIRECTS,
    )

    expect(response?.status).toBe(308)
    expect(response?.headers.get('Location')).toBe(
      'https://zadosti.vednemesicnik.cz/?from=schuzky&x=%C5%BE',
    )
  })

  test('keeps a POST’s path and the port on this computer', () => {
    const response = redirectFromOldHost(
      new Request('http://ucty.localhost:3000/api/v1/requests/status', {
        method: 'POST',
      }),
      APP_REDIRECTS,
    )

    expect(response?.status).toBe(308)
    expect(response?.headers.get('Location')).toBe(
      'http://zadosti.localhost:3000/api/v1/requests/status',
    )
  })

  test.each([
    'https://zadosti.vednemesicnik.cz/',
    'https://vednemesicnik.cz/ucty.vednemesicnik.cz',
    'https://ucty.vednemesicnik.cz.unknown.test/',
  ])('leaves %s alone', (url) => {
    expect(redirectFromOldHost(new Request(url), APP_REDIRECTS)).toBeUndefined()
  })
})
