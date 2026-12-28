import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createAresRegistry } from './ares.server.ts'
import { createLocalRegistry } from './registry.server.ts'

/*
 * Every body here is invented in the shape ARES answers with — `obchodniJmeno`, `dic`, `sidlo` —
 * and no IČO in it belongs to anybody. The register is never reached: `fetch` is handed in.
 */

const URL_BASE = 'https://registr.external.test/ekonomicke-subjekty'

function answering(respond: (url: string) => Response | Promise<Response>) {
  let asked: string[] = []
  let registry = createAresRegistry({
    fetch: async (input) => {
      let url = String(input)
      asked.push(url)
      return await respond(url)
    },
    url: URL_BASE,
  })

  return { asked, registry }
}

const SUBJECT = {
  dic: 'CZ10101013',
  ico: '10101013',
  obchodniJmeno: 'Město Příklad',
  sidlo: {
    cisloDomovni: 10,
    cisloOrientacni: 1,
    cisloOrientacniPismeno: 'a',
    kodStatu: 'CZ',
    nazevObce: 'Příkladov',
    nazevUlice: 'Příkladná',
    psc: 99901,
    textovaAdresa: 'Příkladná 10/1a, 999 01 Příkladov',
  },
}

describe('the ARES register', () => {
  it('asks for the IČO without its spaces, and maps the party into the block’s shape', async () => {
    let { asked, registry } = answering(() => Response.json(SUBJECT))

    assert.deepEqual(await registry.lookup('1010 1013'), {
      party: {
        city: 'Příkladov',
        name: 'Město Příklad',
        street: 'Příkladná 10/1a',
        taxNumber: 'CZ10101013',
        zip: '999 01',
      },
      status: 'found',
    })
    assert.deepEqual(asked, [`${URL_BASE}/10101013`])
  })

  it('writes a house with no street under the part of the town it is numbered in', async () => {
    let { registry } = answering(() =>
      Response.json({
        obchodniJmeno: 'Spolek Příklad 5',
        sidlo: {
          cisloDomovni: 12,
          nazevCastiObce: 'Dolní Příkladov',
          nazevObce: 'Příkladov',
          psc: 901,
        },
      }),
    )

    let lookup = await registry.lookup('20202020')
    assert.equal(lookup.status, 'found')
    assert.deepEqual(lookup.status === 'found' && lookup.party, {
      city: 'Příkladov',
      name: 'Spolek Příklad 5',
      street: 'Dolní Příkladov 12',
      taxNumber: '',
      zip: '009 01',
    })
  })

  it('tells an IČO it does not know from an outage', async () => {
    let { registry } = answering(() => Response.json({ kod: 'NENALEZENO' }, { status: 404 }))

    assert.deepEqual(await registry.lookup('20202020'), { status: 'not-found' })
  })

  it('answers unreachable for every way the service can fail, and never throws', async () => {
    let failure: () => Response | Promise<Response> = () => new Response(null, { status: 500 })
    let { registry } = answering(() => failure())

    assert.deepEqual(await registry.lookup('10101013'), { status: 'unreachable' })

    failure = () => Response.json({ kod: 'CHYBA_VSTUPU' }, { status: 400 })
    assert.deepEqual(await registry.lookup('10101013'), { status: 'unreachable' })

    failure = () => new Response('<html>údržba</html>', { status: 200 })
    assert.deepEqual(await registry.lookup('10101013'), { status: 'unreachable' })

    failure = () => Response.json({ ico: '10101013' })
    assert.deepEqual(await registry.lookup('10101013'), { status: 'unreachable' })

    failure = () => Promise.reject(new TypeError('fetch failed'))
    assert.deepEqual(await registry.lookup('10101013'), { status: 'unreachable' })
  })

  it('gives up on a register that does not answer in time', async () => {
    let registry = createAresRegistry({
      /*
       * A register that holds the request for a second. The held timer is what keeps the
       * process alive meanwhile: `AbortSignal.timeout` does not, so without it the worker
       * would exit before the signal it is waiting for ever fires.
       */
      fetch: (_input, init) =>
        new Promise((resolve, reject) => {
          let held = setTimeout(() => resolve(Response.json(SUBJECT)), 1000)
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(held)
            reject(init.signal?.reason)
          })
        }),
      timeoutMs: 10,
      url: URL_BASE,
    })

    assert.deepEqual(await registry.lookup('10101013'), { status: 'unreachable' })
  })
})

describe('the local register', () => {
  it('reaches every state the form draws from an IČO alone', async () => {
    let registry = createLocalRegistry()

    let withTaxNumber = await registry.lookup('1010 1013')
    let withoutTaxNumber = await registry.lookup('20202020')

    assert.equal(withTaxNumber.status === 'found' && withTaxNumber.party.taxNumber, 'CZ10101013')
    assert.equal(withoutTaxNumber.status === 'found' && withoutTaxNumber.party.taxNumber, '')
    assert.deepEqual(await registry.lookup('30303030'), { status: 'unreachable' })
    assert.deepEqual(await registry.lookup('40404040'), { status: 'not-found' })
  })
})
