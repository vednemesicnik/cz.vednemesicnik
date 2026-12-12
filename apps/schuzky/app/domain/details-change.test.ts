import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { hasTexts, textsNotIn } from './detail-texts.ts'
import {
  changedDetails,
  type DetailsForm,
  DRAWN_FIELDS,
  readDetailsForm,
  redrawnDetails,
  storedDetails,
} from './details-change.ts'

const MEETING = {
  description: 'Program:\nrozpočet',
  place: 'Klubovna',
  title: 'Schůze výboru',
}

/** The form drawn from `MEETING`, with what the organiser typed over it. */
function typed(texts: Partial<typeof MEETING>): DetailsForm {
  return { ...storedDetails(MEETING), ...texts }
}

describe('changedDetails', () => {
  it('finds nothing in a form sent as it was drawn', () => {
    assert.deepEqual(changedDetails(MEETING, typed({})), {})
  })

  it('names only the fields the organiser changed, as they are stored', () => {
    assert.deepEqual(changedDetails(MEETING, typed({ place: '  Kavárna\nu nádraží ' })), {
      place: 'Kavárna u nádraží',
    })
    assert.deepEqual(changedDetails(MEETING, typed({ description: '', place: '' })), {
      description: '',
      place: '',
    })
  })

  it('takes the line ends and the spaces around a text for no change', () => {
    let sent = typed({ description: 'Program:\r\nrozpočet\r\n', title: ' Schůze výboru ' })
    assert.deepEqual(changedDetails(MEETING, sent), {})
    sent.drawn.description = 'Program:\r\nrozpočet'
    assert.deepEqual(changedDetails(MEETING, sent), {})
  })

  it('leaves what changed elsewhere since the form was drawn', () => {
    let now = { ...MEETING, place: 'Kavárna' }
    assert.deepEqual(changedDetails(now, typed({ title: 'Porada' })), { title: 'Porada' })
  })

  it('lets what was typed win over what changed elsewhere in the same field', () => {
    let now = { ...MEETING, place: 'Kavárna' }
    assert.deepEqual(changedDetails(now, typed({ place: 'Sál' })), { place: 'Sál' })
    assert.deepEqual(changedDetails(now, typed({ place: 'Kavárna' })), {})
  })

  it('takes a field without the text it was drawn with for a changed one', () => {
    let form = { ...typed({}), drawn: { description: MEETING.description, title: MEETING.title } }
    assert.deepEqual(changedDetails(MEETING, form), {})
    assert.deepEqual(changedDetails({ ...MEETING, place: 'Kavárna' }, form), { place: 'Klubovna' })
    assert.deepEqual(changedDetails(MEETING, form, true), { place: 'Klubovna' })
    assert.deepEqual(changedDetails(MEETING, typed({}), true), {})
  })
})

describe('redrawnDetails', () => {
  it('keeps what was typed and leaves out the text its field was drawn with', () => {
    let form = redrawnDetails(MEETING, typed({ place: ' Kavárna' }))
    assert.equal(form.place, ' Kavárna')
    assert.deepEqual(form.drawn, { description: MEETING.description, title: MEETING.title })
  })

  it('draws the fields left alone as the meeting has them now', () => {
    let now = { ...MEETING, title: 'Porada' }
    let form = redrawnDetails(now, typed({ place: 'Kavárna' }))
    assert.equal(form.title, 'Porada')
    assert.equal(form.drawn.title, 'Porada')
  })

  it('sends the old text put back once the change without an answer has landed', () => {
    let again = { ...redrawnDetails(MEETING, typed({ place: 'Kavárna' })), place: 'Klubovna' }
    assert.deepEqual(changedDetails({ ...MEETING, place: 'Kavárna' }, again), { place: 'Klubovna' })
    assert.deepEqual(redrawnDetails(MEETING, again).drawn.place, undefined)
  })
})

describe('readDetailsForm', () => {
  it('reads the texts and those the form was drawn with, a missing one left out', () => {
    let data = new FormData()
    data.set('title', 'Porada')
    data.set('description', '')
    data.set('place', 'Sál')
    data.set(DRAWN_FIELDS.title, 'Schůze výboru')
    data.set(DRAWN_FIELDS.place, '')
    assert.deepEqual(readDetailsForm(data), {
      description: '',
      drawn: { place: '', title: 'Schůze výboru' },
      place: 'Sál',
      title: 'Porada',
    })
  })
})

describe('a meeting’s texts', () => {
  it('are missing only where they differ and say something', () => {
    let texts = { description: '', place: 'Klubovna', title: 'Porada' }
    assert.deepEqual(textsNotIn(MEETING, texts), { title: 'Porada' })
  })

  it('are compared only where they are given', () => {
    assert.equal(hasTexts(MEETING, { place: 'Klubovna' }), true)
    assert.equal(hasTexts(MEETING, { place: 'Klubovna', title: 'Porada' }), false)
    assert.equal(hasTexts(MEETING, { description: '' }), false)
  })
})
