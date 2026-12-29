import { describe, expect, test } from 'vitest'

import {
  FAKTURACE_HOSTS,
  PORTAL_HOSTS,
  PUBLIKACE_HOSTS,
  SCHUZKY_HOSTS,
  UKOLY_HOSTS,
  ZADOSTI_HOSTS,
} from './app-hosts.ts'

const WEB_AND_UNKNOWN_HOSTS = [
  'fakturace.vednemesicnik.cz.unknown.test',
  'schuzky.vednemesicnik.cz.unknown.test',
  'vednemesicnik.cz',
  'cz-vednemesicnik.fly.dev',
  'localhost',
  'member.localhost',
  'portal.vednemesicnik.cz.unknown.test',
  'publikace.vednemesicnik.cz.unknown.test',
  'ukoly.vednemesicnik.cz.unknown.test',
  'zadosti.vednemesicnik.cz.unknown.test',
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

describe('ZADOSTI_HOSTS', () => {
  test.each(['zadosti.vednemesicnik.cz', 'zadosti.localhost'])(
    'holds %s',
    (hostname) => {
      expect(ZADOSTI_HOSTS.has(hostname)).toBe(true)
    },
  )

  test.each(WEB_AND_UNKNOWN_HOSTS)('leaves out %s', (hostname) => {
    expect(ZADOSTI_HOSTS.has(hostname)).toBe(false)
  })

  test('shares no host with Publikace', () => {
    expect(
      [...ZADOSTI_HOSTS].filter((host) => PUBLIKACE_HOSTS.has(host)),
    ).toEqual([])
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

  test('shares no host with Publikace or Žádosti', () => {
    expect(
      [...SCHUZKY_HOSTS].filter(
        (host) => PUBLIKACE_HOSTS.has(host) || ZADOSTI_HOSTS.has(host),
      ),
    ).toEqual([])
  })
})

describe('PORTAL_HOSTS', () => {
  test.each(['portal.vednemesicnik.cz', 'portal.localhost'])(
    'holds %s',
    (hostname) => {
      expect(PORTAL_HOSTS.has(hostname)).toBe(true)
    },
  )

  test.each(WEB_AND_UNKNOWN_HOSTS)('leaves out %s', (hostname) => {
    expect(PORTAL_HOSTS.has(hostname)).toBe(false)
  })

  test('shares no host with Publikace, Žádosti or Schůzky', () => {
    expect(
      [...PORTAL_HOSTS].filter(
        (host) =>
          PUBLIKACE_HOSTS.has(host) ||
          ZADOSTI_HOSTS.has(host) ||
          SCHUZKY_HOSTS.has(host),
      ),
    ).toEqual([])
  })
})

describe('UKOLY_HOSTS', () => {
  test.each(['ukoly.vednemesicnik.cz', 'ukoly.localhost'])(
    'holds %s',
    (hostname) => {
      expect(UKOLY_HOSTS.has(hostname)).toBe(true)
    },
  )

  test.each(WEB_AND_UNKNOWN_HOSTS)('leaves out %s', (hostname) => {
    expect(UKOLY_HOSTS.has(hostname)).toBe(false)
  })

  test('shares no host with Publikace, Žádosti, Schůzky or Portál', () => {
    expect(
      [...UKOLY_HOSTS].filter(
        (host) =>
          PUBLIKACE_HOSTS.has(host) ||
          ZADOSTI_HOSTS.has(host) ||
          SCHUZKY_HOSTS.has(host) ||
          PORTAL_HOSTS.has(host),
      ),
    ).toEqual([])
  })
})

describe('FAKTURACE_HOSTS', () => {
  test.each(['fakturace.vednemesicnik.cz', 'fakturace.localhost'])(
    'holds %s',
    (hostname) => {
      expect(FAKTURACE_HOSTS.has(hostname)).toBe(true)
    },
  )

  test.each(WEB_AND_UNKNOWN_HOSTS)('leaves out %s', (hostname) => {
    expect(FAKTURACE_HOSTS.has(hostname)).toBe(false)
  })

  test('shares no host with Publikace, Žádosti, Schůzky, Portál or Úkoly', () => {
    expect(
      [...FAKTURACE_HOSTS].filter(
        (host) =>
          PUBLIKACE_HOSTS.has(host) ||
          ZADOSTI_HOSTS.has(host) ||
          SCHUZKY_HOSTS.has(host) ||
          PORTAL_HOSTS.has(host) ||
          UKOLY_HOSTS.has(host),
      ),
    ).toEqual([])
  })
})
