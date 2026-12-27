import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { type Environment, sourceEndpoints } from './environment.server.ts'
import { CATALOGUE } from './sources/catalogue.ts'

const SECRET = 'tajemstvi-zdroje-nejmene-32-znaku-dlouhe'

/** Every source but Úkoly turned on, as production has them until Úkoly's first version. */
const WITHOUT_UKOLY: Environment = {
  NODE_ENV: 'production',
  SOURCE_SECRET_PUBLIKACE: SECRET,
  SOURCE_SECRET_SCHUZKY: SECRET,
  SOURCE_SECRET_ZADOSTI: SECRET,
  SOURCE_URL_PUBLIKACE: 'https://publikace.vednemesicnik.test',
  SOURCE_URL_SCHUZKY: 'https://schuzky.vednemesicnik.test',
  SOURCE_URL_ZADOSTI: 'https://zadosti.vednemesicnik.test',
}

function namesOf(environment: Environment): string[] {
  return sourceEndpoints(environment, CATALOGUE).map(({ source }) => source.name)
}

describe('sourceEndpoints', () => {
  it('asks no source without a secret, whether its URL is set or not', () => {
    let others = ['publikace', 'zadosti', 'schuzky']
    let url = { SOURCE_URL_UKOLY: 'https://ukoly.vednemesicnik.test' }

    assert.deepEqual(namesOf(WITHOUT_UKOLY), others)
    assert.deepEqual(namesOf({ ...WITHOUT_UKOLY, ...url }), others)
    assert.deepEqual(namesOf({ ...WITHOUT_UKOLY, ...url, SOURCE_SECRET_UKOLY: SECRET }), [
      ...others,
      'ukoly',
    ])
  })
})
