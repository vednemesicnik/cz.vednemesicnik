import * as assert from '../assert.ts'
import { describe, it } from 'remix/test'

import { developmentAddress } from './development-server.server.ts'

describe('the address of an app’s own server', () => {
  it('prints the port it listens on when nothing supervises it', () => {
    assert.deepEqual(developmentAddress({}, 44100), {
      isHmr: false,
      port: 44100,
      printedPort: 44100,
    })
  })

  it('prints the HMR proxy’s port when the proxy holds it', () => {
    assert.deepEqual(
      developmentAddress({ HMR_PROXY_PORT: '44100', PORT: '51234', REMIX_NODE_HMR: '1' }, 44100),
      { isHmr: true, port: 51234, printedPort: 44100 },
    )
  })
})
