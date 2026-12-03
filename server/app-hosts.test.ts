import { describe, expect, test } from 'vitest'

import { PUBLIKACE_HOSTS, UCTY_HOSTS } from './app-hosts.ts'

const WEB_AND_UNKNOWN_HOSTS = [
  'vednemesicnik.cz',
  'cz-vednemesicnik.fly.dev',
  'localhost',
  'member.localhost',
  'publikace.vednemesicnik.cz.unknown.test',
  'ucty.vednemesicnik.cz.unknown.test',
]

describe('PUBLIKACE_HOSTS', () => {
  test.each(['publikace.vednemesicnik.cz', 'publikace.localhost'])(
    'holds %s',
    (hostname) => {
      expect(PUBLIKACE_HOSTS.has(hostname)).toBe(true)
    },
  )

  test.each(WEB_AND_UNKNOWN_HOSTS)('leaves out %s', (hostname) => {
    expect(PUBLIKACE_HOSTS.has(hostname)).toBe(false)
  })
})

describe('UCTY_HOSTS', () => {
  test.each(['ucty.vednemesicnik.cz', 'ucty.localhost'])(
    'holds %s',
    (hostname) => {
      expect(UCTY_HOSTS.has(hostname)).toBe(true)
    },
  )

  test.each(WEB_AND_UNKNOWN_HOSTS)('leaves out %s', (hostname) => {
    expect(UCTY_HOSTS.has(hostname)).toBe(false)
  })

  test('shares no host with Publikace', () => {
    expect([...UCTY_HOSTS].filter((host) => PUBLIKACE_HOSTS.has(host))).toEqual(
      [],
    )
  })
})
