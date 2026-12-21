import type { ErrorEvent } from '@sentry/react-router'
import { describe, expect, test } from 'vitest'

import { scrubSentryEvent } from './scrub-sentry-event'

const SIGN_IN_LINK =
  'https://test.local/administration/sign-in/magic-link/verify?token=secret-token&email=owner%40local.dev'

const scrub = (event: Partial<ErrorEvent>) =>
  scrubSentryEvent({ type: undefined, ...event })

describe('scrubSentryEvent', () => {
  test('drops the body, cookies and query string of the request', () => {
    const { request } = scrub({
      request: {
        cookies: { session: 'secret-session' },
        data: 'email=owner%40local.dev&password=secret-password',
        method: 'POST',
        query_string: 'token=secret-token',
        url: SIGN_IN_LINK,
      },
    })

    expect(request).toEqual({
      method: 'POST',
      url: 'https://test.local/administration/sign-in/magic-link/verify',
    })
  })

  test('drops secret headers in any case and the query of the referer', () => {
    const { request } = scrub({
      request: {
        headers: {
          Authorization: 'Bearer secret',
          cookie: 'session=secret',
          referer: SIGN_IN_LINK,
          'user-agent': 'probe',
          'X-Origin-Secret': 'secret',
        },
      },
    })

    expect(request?.headers).toEqual({
      referer: 'https://test.local/administration/sign-in/magic-link/verify',
      'user-agent': 'probe',
    })
  })

  test('removes query strings from breadcrumbs', () => {
    const { breadcrumbs } = scrub({
      breadcrumbs: [
        {
          category: 'navigation',
          data: { from: SIGN_IN_LINK, to: '/administration?page=2#top' },
        },
        {
          category: 'fetch',
          data: {
            'http.fragment': 'secret-fragment',
            'http.query': 'token=secret-token',
            method: 'POST',
            status_code: 200,
            url: '/administration/sign-in/magic-link/verify.data?token=secret-token',
          },
        },
        { category: 'console', message: 'no data' },
      ],
    })

    expect(breadcrumbs).toEqual([
      {
        category: 'navigation',
        data: {
          from: 'https://test.local/administration/sign-in/magic-link/verify',
          to: '/administration',
        },
      },
      {
        category: 'fetch',
        data: {
          method: 'POST',
          status_code: 200,
          url: '/administration/sign-in/magic-link/verify.data',
        },
      },
      { category: 'console', message: 'no data' },
    ])
  })

  test('leaves an event without a request or breadcrumbs as it is', () => {
    const event = { message: 'probe', type: undefined }

    expect(scrubSentryEvent(event)).toEqual({ message: 'probe' })
  })

  describe.each([
    ["Publikace's shared link", '/l/secret-key/article', '/l/…/article'],
    [
      "Publikace's shared link, percent-encoded",
      '/%6c/secret-key/article',
      '/%6c/…/article',
    ],
    ["a guest's link", '/m/meeting/i/secret-token', '/m/meeting/i/…'],
    [
      "a guest's link, its first segment percent-encoded",
      '/%6d/meeting/i/secret-token',
      '/%6d/meeting/i/…',
    ],
    [
      "a guest's link, its third segment percent-encoded",
      '/m/meeting/%69/secret-token',
      '/m/meeting/%69/…',
    ],
    ["a meeting's open link", '/m/meeting/o/secret-token', '/m/meeting/o/…'],
    [
      "a meeting's open link, percent-encoded",
      '/m/meeting/%6F/secret-token',
      '/m/meeting/%6F/…',
    ],
    [
      'a link with dot segments',
      '/x/../m/meeting/%2e/i/secret-token',
      '/m/meeting/i/…',
    ],
    [
      'a link with backslashes',
      '\\m\\meeting\\i\\secret-token',
      '/m/meeting/i/…',
    ],
  ])('%s', (_name, path, scrubbedPath) => {
    const link = `https://app.vednemesicnik.test${path}`
    const scrubbedLink = `https://app.vednemesicnik.test${scrubbedPath}`

    test('loses its key in the transaction name', () => {
      expect(scrub({ transaction: `POST ${path}` }).transaction).toBe(
        `POST ${scrubbedPath}`,
      )
    })

    test('loses its key in the address and the referer', () => {
      const { request } = scrub({
        request: { headers: { Referer: `${link}?from=mail` }, url: link },
      })

      expect(request).toEqual({
        headers: { Referer: scrubbedLink },
        url: scrubbedLink,
      })
    })

    test('loses its key in a breadcrumb', () => {
      const { breadcrumbs } = scrub({
        breadcrumbs: [{ data: { from: path, to: link, url: link } }],
      })

      expect(breadcrumbs).toEqual([
        { data: { from: scrubbedPath, to: scrubbedLink, url: scrubbedLink } },
      ])
    })
  })

  test.each([
    'GET /',
    'GET /m/meeting',
    'GET /m/meeting/confirm/7',
    'GET /administration/articles/%C4%8D/../edit',
    'GET /%E0%A4%A/page',
    '/articles/:slug',
    'https://vednemesicnik.test/articles/i/o',
    'about:blank',
    '',
  ])('leaves %j as it is', (address) => {
    const { breadcrumbs, transaction } = scrub({
      breadcrumbs: [{ data: { url: address } }],
      transaction: address,
    })

    expect(transaction).toBe(address)
    expect(breadcrumbs?.[0].data?.url).toBe(address)
  })
})
