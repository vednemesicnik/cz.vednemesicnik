import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { RefusedSigner } from '../../../domain/invoice.ts'
import { signerInBand } from './signer-words.ts'

const OUTSIDE: RefusedSigner = { name: 'Hana Vzorová', standing: 'outside' }
const UNVERIFIED: RefusedSigner = { name: 'Hana Vzorová', standing: 'unverified' }

describe('the band of a draft a rule left', () => {
  it('says why under the signer, and nothing where the signer was not the reason', () => {
    assert.match(signerInBand({ detail: '', signer: OUTSIDE }) ?? '', /nebyl při pokusu/)
    assert.match(signerInBand({ detail: '', signer: UNVERIFIED }) ?? '', /Celých 24 hodin/)
    assert.equal(signerInBand({ detail: 'pravidlo mělo vytvořit jen koncept', signer: null }), null)
  })

  /* Both reasons met that day. Once the address is filled in, only a signer in no group is left. */
  it('claims no 24 hours of waiting for a draft left at once for its address', () => {
    let detail = 'chyběla adresa odběratele'

    assert.equal(signerInBand({ detail, signer: UNVERIFIED }), null)
    assert.match(signerInBand({ detail, signer: OUTSIDE }) ?? '', /^Vystavte fakturu sami/)
  })
})
