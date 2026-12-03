import { describe, expect, test } from 'vitest'

import { ACCOUNTS_HOSTS, PUBLICATIONS_HOSTS } from './app-hosts.ts'

const WEB_AND_UNKNOWN_HOSTS = [
  'vednemesicnik.cz',
  'cz-vednemesicnik.fly.dev',
  'localhost',
  'member.localhost',
  'publikace.vednemesicnik.cz.unknown.test',
  'ucty.vednemesicnik.cz.unknown.test',
]

describe('PUBLICATIONS_HOSTS', () => {
  test.each(['publikace.vednemesicnik.cz', 'publikace.localhost'])(
    'holds %s',
    (hostname) => {
      expect(PUBLICATIONS_HOSTS.has(hostname)).toBe(true)
    },
  )

  test.each(WEB_AND_UNKNOWN_HOSTS)('leaves out %s', (hostname) => {
    expect(PUBLICATIONS_HOSTS.has(hostname)).toBe(false)
  })
})

describe('ACCOUNTS_HOSTS', () => {
  test.each(['ucty.vednemesicnik.cz', 'ucty.localhost'])(
    'holds %s',
    (hostname) => {
      expect(ACCOUNTS_HOSTS.has(hostname)).toBe(true)
    },
  )

  test.each(WEB_AND_UNKNOWN_HOSTS)('leaves out %s', (hostname) => {
    expect(ACCOUNTS_HOSTS.has(hostname)).toBe(false)
  })

  test('shares no host with Publikace', () => {
    expect(
      [...ACCOUNTS_HOSTS].filter((host) => PUBLICATIONS_HOSTS.has(host)),
    ).toEqual([])
  })
})
