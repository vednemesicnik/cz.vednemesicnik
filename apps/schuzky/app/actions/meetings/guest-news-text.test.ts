import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  guestsSentText,
  guestsToldOfPlaceText,
  guestsToldText,
  toldDetail,
} from './guest-news-text.ts'

/** The text as it is read, without the non-breaking spaces. */
function plain(text: string | undefined): string | undefined {
  return text?.replaceAll('\u00a0', ' ')
}

describe('What the organiser reads of e-mails to guests', () => {
  it('speaks of one guest and of several', () => {
    assert.equal(plain(guestsToldText(1)), 'Hostovi pošlou e-mail i Schůzky.')
    assert.equal(plain(guestsToldText(3)), 'Hostům pošlou e-mail i Schůzky.')
    assert.equal(
      plain(guestsToldOfPlaceText(1)),
      'Schůzky pošlou hostovi e-mail jen při změně místa.',
    )
    assert.equal(
      plain(guestsToldOfPlaceText(3)),
      'Schůzky pošlou hostům e-mail jen při změně místa.',
    )
  })

  it('counts the e-mails that left', () => {
    assert.equal(plain(guestsSentText(1)), 'Schůzky odeslaly e-mail 1 hostovi.')
    assert.equal(plain(guestsSentText(3)), 'Schůzky odeslaly e-mail 3 hostům.')
    assert.equal(plain(guestsSentText(5)), 'Schůzky odeslaly e-mail 5 hostům.')
  })

  it('says in a toast only who really told somebody', () => {
    assert.equal(toldDetail(null, 0), undefined)
    assert.equal(toldDetail('Google upozorní pozvané.', 0), 'Google upozorní pozvané.')
    assert.equal(
      plain(toldDetail('Google upozorní pozvané.', 1)),
      'Google upozorní pozvané. Schůzky odeslaly e-mail 1 hostovi.',
    )
  })
})
