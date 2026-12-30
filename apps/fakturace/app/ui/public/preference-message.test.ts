import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { PreferenceOption } from './preference-island.tsx'
import { couldNotSave } from './preference-message.ts'

/**
 * The sentence a refused save leaves behind, pinned to the words design settled.
 *
 * `9g` fixes its shape as **what failed — what holds now**, and the second half is the part
 * worth a test: it is easy to read as politeness and delete. It is not. Clicks collapse
 * while a request is in the air, so the position the switch fell back to can be two clicks
 * old — without naming it, the sentence leaves somebody staring at a choice they never made.
 *
 * The value is quoted from the button rather than reworded, so the eye can find the same
 * word on the control above. That is why this is not tested against a literal list of
 * strings: what has to hold is that the sentence and the segment read from one source.
 */

const QR: PreferenceOption[] = [
  { label: 'Ano', value: 'yes' },
  { label: 'Ne', value: 'no' },
]

const ISSUER_LABEL: PreferenceOption[] = [
  { label: 'Vystavil', value: 'Vystavil' },
  { label: 'Vystavila', value: 'Vystavila' },
]

describe('the sentence for a preference that would not save', () => {
  /*
   * The subject is carried separately from the label above the switch because Czech will not
   * lend the label out: the sentence needs *QR platbu* where the control says *QR platba*.
   */
  it('names what failed, in the case the sentence needs, and what holds now', () => {
    assert.equal(
      couldNotSave({ subject: 'QR platbu' }, QR, 'yes'),
      'QR platbu se nepodařilo uložit — zůstává Ano.',
    )
  })

  /*
   * A label that is the start of a sentence — *Na dokladu se podepisujete jako* — has no
   * noun to lend, and the only substitutes are words from inside the app. The sentence
   * turns impersonal and names where the value holds instead; both halves stay, because the
   * second is what the specimen it replaced was drawing.
   */
  it('turns impersonal where the label lends no subject, and says where the value holds', () => {
    assert.equal(
      couldNotSave({ holds: 'na dokladu' }, ISSUER_LABEL, 'Vystavil'),
      'Nepodařilo se uložit — na dokladu zůstává Vystavil.',
    )
  })

  /*
   * A value the switch cannot be in has no honest half to offer, and a sentence trailing
   * "zůstává ." would be worse than the failure it reports. Nothing produces one today —
   * the caller only ever passes a value the server confirmed — so this pins the shape
   * rather than a behaviour anybody can reach.
   */
  it('says nothing it cannot back up', () => {
    assert.doesNotMatch(couldNotSave({ subject: 'QR platbu' }, QR, 'mauve'), /zůstává/)
  })
})
