import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { noticeEmail } from './notice-email.server.ts'
import type {
  Cancellation,
  DateConfirmed,
  DateDropped,
  MeetingChanged,
  Notice,
} from './send-notice.server.ts'

/* The app's e-mails to a guest about a confirmed meeting (`14ah`–`14aj`) and its sentence in `14u`. */

const TITLE = 'Redakční rada · prosinec'
const LINK = 'https://schuzky.vednemesicnik.test/m/k1/i/token'
const CHANGED_TOO = 'O téže změně vám může napsat i Kalendář Google.'
const MEET = 'Odkaz na Google Meet najdete na stránce schůzky. Může se tam objevit až za chvíli.'
const NO_PLACE = 'Nové místo není uvedené.'

const COMMON = {
  idempotencyKey: 'k1:news:1',
  isGuest: true as const,
  link: LINK,
  meeting: {
    deadline: '2026-11-27',
    durationMinutes: 90,
    key: 'k1',
    slots: ['2026-12-01T18:00'],
    title: TITLE,
  },
  organiser: { email: 'marie.horakova@vednemesicnik.test', name: 'Marie Horáková' },
  to: 'petr.maly@external.test',
}

const FIRST = { end: '2026-12-01T19:30', start: '2026-12-01T18:00' }
const SECOND = { end: '2026-12-02T18:30', start: '2026-12-02T17:00' }

const CONFIRMED: DateConfirmed = {
  ...COMMON,
  kind: 'date-confirmed',
  now: { ...FIRST, hasMeet: true, place: 'Klubovna spolku' },
}

const CHANGED: MeetingChanged = {
  ...COMMON,
  before: { ...FIRST, place: 'Klubovna spolku' },
  change: { isDateNew: true, place: 'new' },
  kind: 'meeting-changed',
  now: { ...SECOND, hasMeet: false, place: 'Čítárna knihovny' },
}

const DROPPED: DateDropped = { ...COMMON, date: FIRST, kind: 'date-dropped' }

const CANCELLED: Cancellation = {
  ...COMMON,
  dates: [FIRST],
  isToldByCalendar: true,
  kind: 'cancellation',
}

/** The e-mail's own lines, between the greeting and the button, with `*` around what is bold. */
function middleOf(notice: Notice): string[] {
  let lines = (noticeEmail(notice).htmlBody.split('<body')[1] ?? '')
    .replace(/^[^>]*>/, '')
    .replaceAll(/<li[^>]*><b>([^<]*)<\/b>/g, '*$1*')
    .replaceAll(/<\/(?:p|li|td)>/g, '\n')
    .replaceAll(/<[^>]+>/g, '')
    .replaceAll('\u00a0', ' ')
    .split('\n')
    .filter((line) => line !== '')
  return lines.slice(lines.indexOf('Dobrý den,') + 1, lines.indexOf('Otevřít schůzku'))
}

describe('the confirmed date', () => {
  it('says when and where, with the zone and where the Meet link is', () => {
    assert.equal(noticeEmail(CONFIRMED).subject, `Potvrzený termín: ${TITLE}`)
    assert.deepEqual(middleOf(CONFIRMED), [
      `schůzka ${TITLE}, kterou organizuje Marie Horáková, má potvrzený termín.`,
      'Kdy a kde se sejdeme:',
      '*úterý 1. prosince 2026, 18:00–19:30 SEČ*',
      'Klubovna spolku',
      MEET,
      'Pokud vám na tutéž schůzku přijde i pozvánka z Kalendáře Google, potvrďte účast přímo v ní. Jinak můžete odpovědět na tento e-mail.',
    ])
  })

  it('asks only when where neither a place nor Meet says where', () => {
    let bare = { ...CONFIRMED, now: { ...FIRST, hasMeet: false, place: '' } }
    assert.deepEqual(middleOf(bare).slice(1, 3), [
      'Kdy se sejdeme:',
      '*úterý 1. prosince 2026, 18:00–19:30 SEČ*',
    ])
  })

  it('names the zone that holds on the day', () => {
    let summer = { end: '2026-07-01T19:30', start: '2026-07-01T18:00' }
    let lines = middleOf({ ...CONFIRMED, now: { ...summer, hasMeet: false, place: '' } })
    assert.ok(lines.includes('*středa 1. července 2026, 18:00–19:30 SELČ*'))
  })
})

describe('the changed meeting', () => {
  it('tells a new date and place, and what holds no more', () => {
    assert.equal(noticeEmail(CHANGED).subject, `Nový termín a místo: ${TITLE}`)
    assert.deepEqual(middleOf(CHANGED), [
      `schůzka ${TITLE}, kterou organizuje Marie Horáková, má nový termín i nové místo.`,
      'Teď platí:',
      '*středa 2. prosince 2026, 17:00–18:30 SEČ*',
      '*Čítárna knihovny*',
      'Už neplatí:',
      'úterý 1. prosince 2026, 18:00–19:30',
      'Klubovna spolku',
      CHANGED_TOO,
    ])
  })

  it('tells a new date over the place that stays', () => {
    let notice: MeetingChanged = {
      ...CHANGED,
      change: { isDateNew: true, place: 'kept' },
      now: { ...SECOND, hasMeet: true, place: 'Klubovna spolku' },
    }
    assert.equal(noticeEmail(notice).subject, `Nový termín schůzky: ${TITLE}`)
    assert.deepEqual(middleOf(notice), [
      `schůzka ${TITLE}, kterou organizuje Marie Horáková, má nový termín.`,
      'Teď platí:',
      '*středa 2. prosince 2026, 17:00–18:30 SEČ*',
      'Klubovna spolku',
      MEET,
      'Už neplatí:',
      'úterý 1. prosince 2026, 18:00–19:30',
      CHANGED_TOO,
    ])
  })

  it('tells a new place, and lists nothing gone where there was none', () => {
    let notice: MeetingChanged = {
      ...CHANGED,
      change: { isDateNew: false, place: 'new' },
      now: { ...FIRST, hasMeet: false, place: 'Čítárna knihovny' },
    }
    assert.equal(noticeEmail(notice).subject, `Nové místo schůzky: ${TITLE}`)
    let first = [
      `schůzka ${TITLE}, kterou organizuje Marie Horáková, má nové místo.`,
      'Teď platí:',
      'úterý 1. prosince 2026, 18:00–19:30 SEČ',
      '*Čítárna knihovny*',
    ]
    assert.deepEqual(middleOf(notice), [...first, 'Už neplatí:', 'Klubovna spolku', CHANGED_TOO])
    let without = { ...notice, before: { ...FIRST, place: '' } }
    assert.deepEqual(middleOf(without), [...first, CHANGED_TOO])
  })

  it('says that a dropped place has no other, with a new date or without', () => {
    let notice: MeetingChanged = {
      ...CHANGED,
      change: { isDateNew: false, place: 'dropped' },
      now: { ...FIRST, hasMeet: false, place: '' },
    }
    assert.equal(noticeEmail(notice).subject, `Místo už neplatí: ${TITLE}`)
    assert.deepEqual(middleOf(notice), [
      `pro schůzku ${TITLE}, kterou organizuje Marie Horáková, už původní místo neplatí.`,
      'Teď platí:',
      'úterý 1. prosince 2026, 18:00–19:30 SEČ',
      `*${NO_PLACE}*`,
      'Už neplatí:',
      'Klubovna spolku',
      CHANGED_TOO,
    ])
    let both: MeetingChanged = {
      ...notice,
      change: { isDateNew: true, place: 'dropped' },
      now: { ...SECOND, hasMeet: false, place: '' },
    }
    assert.equal(noticeEmail(both).subject, `Nový termín, místo už neplatí: ${TITLE}`)
    assert.deepEqual(middleOf(both), [
      `schůzka ${TITLE}, kterou organizuje Marie Horáková, má nový termín. Původní místo už neplatí.`,
      'Teď platí:',
      '*středa 2. prosince 2026, 17:00–18:30 SEČ*',
      `*${NO_PLACE}*`,
      'Už neplatí:',
      'úterý 1. prosince 2026, 18:00–19:30',
      'Klubovna spolku',
      CHANGED_TOO,
    ])
  })
})

describe('the date that holds no more', () => {
  it('says that the meeting is not cancelled and what comes next', () => {
    assert.equal(noticeEmail(DROPPED).subject, `Termín už neplatí: ${TITLE}`)
    assert.deepEqual(middleOf(DROPPED), [
      `původní termín schůzky ${TITLE}, kterou organizuje Marie Horáková, už neplatí. Schůzka ale není zrušená.`,
      'Neplatný termín:',
      'úterý 1. prosince 2026, 18:00–19:30',
      'Pokud vám z Kalendáře Google přišla zpráva o zrušení události, týká se jen záznamu v kalendáři. Teď nemusíte nic dělat. Pokud se potvrdí nový termín, napíšeme vám.',
    ])
  })
})

describe('the cancellation of a confirmed meeting', () => {
  it('says that Google may write too, only when it deleted the event', () => {
    let sentence = 'O zrušení této schůzky vám může napsat i Kalendář Google.'
    assert.deepEqual(middleOf(CANCELLED).slice(1), [
      'Zrušený termín:',
      'út 1. prosince, 18:00–19:30',
      sentence,
    ])
    assert.ok(!middleOf({ ...CANCELLED, isToldByCalendar: false }).includes(sentence))
  })
})

describe('what an organiser typed', () => {
  it('is escaped in full, however long the title and the place are', () => {
    let place = `Sál <b>A & B</b> ${'x'.repeat(100)}`
    let title = `Porada "s <tím>" ${'y'.repeat(100)}`
    let meeting = { ...COMMON.meeting, title }
    for (let notice of [
      { ...CONFIRMED, meeting, now: { ...FIRST, hasMeet: false, place } },
      { ...CHANGED, before: { ...FIRST, place }, meeting },
      { ...CHANGED, meeting, now: { ...SECOND, hasMeet: false, place } },
    ] as const) {
      let { htmlBody, subject } = noticeEmail(notice)
      assert.ok(subject.endsWith(title))
      assert.ok(htmlBody.includes(`Sál &lt;b&gt;A &amp; B&lt;/b&gt; ${'x'.repeat(100)}`))
      assert.ok(!htmlBody.includes('<tím>') && !htmlBody.includes('<b>A'))
    }
  })
})
