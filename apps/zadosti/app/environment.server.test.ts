import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  DEFAULT_PUBLIC_MAIL_PER_DAY,
  membershipEndpoint,
  publicMailPerDay,
  registerIds,
  rosterSource,
  statusCallers,
} from './environment.server.ts'

describe('PUBLIC_MAIL_PER_DAY', () => {
  it('is 100 unless the deployment says otherwise', () => {
    assert.equal(publicMailPerDay({}), DEFAULT_PUBLIC_MAIL_PER_DAY)
    assert.equal(DEFAULT_PUBLIC_MAIL_PER_DAY, 100)
    assert.equal(publicMailPerDay({ PUBLIC_MAIL_PER_DAY: '40' }), 40)
    assert.throws(() => publicMailPerDay({ PUBLIC_MAIL_PER_DAY: 'unlimited' }))
  })
})

describe('STATUS_SECRET_<CALLER>', () => {
  let schuzky = 'schuzky-secret-of-at-least-32-chars'
  let ukoly = 'ukoly-secret-of-at-least-32-chars!!'

  it('names a caller after each secret set', () => {
    assert.deepEqual(
      statusCallers({
        NODE_ENV: 'production',
        STATUS_SECRET_UKOLY: ukoly,
        STATUS_SECRET_SCHUZKY: schuzky,
        STATUS_SECRET_PORTAL: '',
        STATUS_SECRET_: schuzky,
        GAS_MAIL_SEND_SECRET: schuzky,
      }),
      [
        { name: 'schuzky', secret: schuzky },
        { name: 'ukoly', secret: ukoly },
      ],
    )
    assert.deepEqual(statusCallers({ NODE_ENV: 'production' }), [])
  })

  it('refuses a secret shorter than 32 characters', () => {
    assert.throws(
      () => statusCallers({ STATUS_SECRET_SCHUZKY: 'short' }),
      /STATUS_SECRET_SCHUZKY musí mít aspoň 32 znaků/,
    )
  })
})

describe('GAS_GROUP_MEMBERSHIP_URL and _SECRET', () => {
  let url = 'https://script.google.test/macros/s/membership/exec'

  it('are optional in production too, and set together', () => {
    assert.equal(membershipEndpoint({ NODE_ENV: 'production' }), null)
    assert.deepEqual(
      membershipEndpoint({
        GAS_GROUP_MEMBERSHIP_SECRET: 'secret',
        GAS_GROUP_MEMBERSHIP_URL: url,
        NODE_ENV: 'production',
      }),
      { secret: 'secret', url },
    )
  })

  it('refuse one without the other', () => {
    assert.throws(() => membershipEndpoint({ GAS_GROUP_MEMBERSHIP_URL: url }), /obě/)
    assert.throws(() => membershipEndpoint({ GAS_GROUP_MEMBERSHIP_SECRET: 'secret' }), /obě/)
  })
})

describe('ROSTER_SOURCE_URL and _SECRET', () => {
  let secret = 'roster-secret-of-at-least-32-characters'
  let url = 'https://publikace.vednemesicnik.test'

  it('are optional in production too, and set together', () => {
    assert.equal(rosterSource({ NODE_ENV: 'production' }), null)
    assert.deepEqual(
      rosterSource({
        NODE_ENV: 'production',
        ROSTER_SOURCE_SECRET: secret,
        ROSTER_SOURCE_URL: `${url}/`,
      }),
      { origin: url, secret, url },
    )
  })

  it('refuse one without the other', () => {
    assert.throws(() => rosterSource({ ROSTER_SOURCE_URL: url }), /nastavují obě/)
    assert.throws(() => rosterSource({ ROSTER_SOURCE_SECRET: secret }), /nastavují obě/)
  })
})

describe('MEMBERSHIP_FOLDER_ID and _SPREADSHEET_ID', () => {
  let ids = {
    MEMBERSHIP_FOLDER_ID: 'folder_1-A',
    MEMBERSHIP_SPREADSHEET_ID: 'sheet',
    NODE_ENV: 'test',
  }

  it('are set together, and required in production', () => {
    assert.equal(registerIds({ NODE_ENV: 'test' }), null)
    assert.deepEqual(registerIds(ids), { folderId: 'folder_1-A', spreadsheetId: 'sheet' })
    assert.throws(() => registerIds({ NODE_ENV: 'production' }), /MEMBERSHIP_FOLDER_ID/)
  })

  it('refuse one without the other and an address in place of an ID', () => {
    assert.throws(() => registerIds({ MEMBERSHIP_FOLDER_ID: 'folder', NODE_ENV: 'test' }), /obě/)
    let address = 'https://drive.google.test/folders/folder'
    assert.throws(() => registerIds({ ...ids, MEMBERSHIP_FOLDER_ID: address }), /samotné ID/)
  })
})
