import { describe, expect, test } from 'vitest'

import { PUBLIKACE_HOSTS, SCHUZKY_HOSTS, UCTY_HOSTS } from './app-hosts.ts'

const WEB_AND_UNKNOWN_HOSTS = [
  'schuzky.vednemesicnik.cz.unknown.test',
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

describe('SCHUZKY_HOSTS', () => {
  test.each(['schuzky.vednemesicnik.cz', 'schuzky.localhost'])(
    'holds %s',
    (hostname) => {
      expect(SCHUZKY_HOSTS.has(hostname)).toBe(true)
    },
  )

  test.each(WEB_AND_UNKNOWN_HOSTS)('leaves out %s', (hostname) => {
    expect(SCHUZKY_HOSTS.has(hostname)).toBe(false)
  })

  test('shares no host with Publikace or Účty', () => {
    expect(
      [...SCHUZKY_HOSTS].filter(
        (host) => PUBLIKACE_HOSTS.has(host) || UCTY_HOSTS.has(host),
      ),
    ).toEqual([])
  })
})
