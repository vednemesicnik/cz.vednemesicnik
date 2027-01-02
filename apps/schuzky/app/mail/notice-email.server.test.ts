import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { emailParagraph } from '@vednemesicnik/server-kit/mail/body.server.ts'
import { describe, it } from 'remix/test'

import { noticeEmail } from './notice-email.server.ts'
import type {
  Cancellation,
  DatesChanged,
  Invitation,
  Notice,
  NoticeMeeting,
  VoteConfirmation,
} from './send-notice.server.ts'

const MEETING: NoticeMeeting = {
  deadline: '2026-11-27',
  durationMinutes: 90,
  key: 'k1',
  slots: ['2026-12-01T18:00', '2026-12-03T17:30'],
  title: 'Redakční rada · prosinec',
}

const MARIE = { email: 'marie.horakova@vednemesicnik.test', name: 'Marie Horáková' }
const LENKA = 'lenka.svobodova@vednemesicnik.test'
const PETR = 'petr.maly@external.test'
const LINK = 'https://schuzky.vednemesicnik.test/m/k1'

const INVITATION: Invitation = {
  idempotencyKey: 'k1:invitation:1',
  isGuest: false,
  kind: 'invitation',
  link: LINK,
  meeting: MEETING,
  organiser: MARIE,
  to: LENKA,
}

const CHANGED: DatesChanged = {
  ...INVITATION,
  added: ['2026-12-08T18:00'],
  keepsVote: true,
  kind: 'dates-changed',
  removed: [{ start: '2026-12-03T17:30', vote: 'maybe' }],
}

const CANCELLED: Cancellation = {
  ...INVITATION,
  dates: [{ end: '2026-12-01T20:15', start: '2026-12-01T18:00' }],
  isToldByCalendar: false,
  kind: 'cancellation',
}

const CONFIRMATION: VoteConfirmation = {
  idempotencyKey: 'k1:vote-confirmation:1',
  kind: 'vote-confirmation',
  link: `${LINK}/i/token`,
  meeting: MEETING,
  organiser: MARIE,
  to: PETR,
}

const TO_GUEST = {
  isGuest: true as const,
  link: `${LINK}/i/token`,
  meeting: MEETING,
  organiser: MARIE,
  to: PETR,
}
const DATE = { end: '2026-12-01T19:30', start: '2026-12-01T18:00' }

const TO_ORGANISER = { link: LINK, meeting: MEETING, to: MARIE.email }

const ALL: Notice[] = [
  INVITATION,
  { ...INVITATION, kind: 'reminder' },
  { ...INVITATION, isGuest: true, kind: 'link-again', to: PETR },
  CHANGED,
  CANCELLED,
  CONFIRMATION,
  {
    ...TO_GUEST,
    idempotencyKey: 'k1:date-confirmed:1',
    kind: 'date-confirmed',
    now: { ...DATE, hasMeet: true, place: 'Klubovna' },
  },
  {
    ...TO_GUEST,
    before: { ...DATE, place: 'Klubovna' },
    change: { isDateNew: false, place: 'dropped' },
    idempotencyKey: 'k1:meeting-changed:1',
    kind: 'meeting-changed',
    now: { ...DATE, hasMeet: false, place: '' },
  },
  { ...TO_GUEST, date: DATE, idempotencyKey: 'k1:date-dropped:1', kind: 'date-dropped' },
  { ...TO_ORGANISER, dates: CANCELLED.dates, idempotencyKey: 'k1:pick-date:1', kind: 'pick-date' },
  {
    ...TO_ORGANISER,
    cancelsOn: '2026-12-16',
    idempotencyKey: 'k1:cancellation-warning:1',
    kind: 'cancellation-warning',
  },
]

/** The e-mail's lines as a reader sees them, with plain spaces. */
function linesOf(notice: Notice): string[] {
  return (noticeEmail(notice).htmlBody.split('<body')[1] ?? '')
    .replace(/^[^>]*>/, '')
    .replaceAll(/<\/(?:p|li|td)>/g, '\n')
    .replaceAll(/<[^>]+>/g, '')
    .replaceAll('\u00a0', ' ')
    .split('\n')
    .filter((line) => line !== '')
}

/** Whether `notice` says each of `lines`, in that order. */
function says(notice: Notice, ...lines: string[]): void {
  let said = linesOf(notice)
  assert.deepEqual(
    said.filter((line) => lines.includes(line)),
    lines,
  )
}

describe('every e-mail', () => {
  it('comes from Schůzky under its key, and answers go to the organiser who wrote it', () => {
    for (let notice of ALL) {
      let message = noticeEmail(notice)
      let isToOrganiser = notice.kind === 'pick-date' || notice.kind === 'cancellation-warning'
      assert.equal(message.name, 'Schůzky Vedneměsíčník')
      assert.equal(message.idempotencyKey, notice.idempotencyKey)
      assert.equal(message.to, notice.to)
      assert.equal(message.replyTo, isToOrganiser ? undefined : MARIE.email)
      assert.equal(
        linesOf(notice).includes('Odpovědí na tento e-mail píšete organizátorovi schůzky.'),
        !isToOrganiser,
      )
      assert.equal(message.htmlBody.split(`href="${notice.link}"`).length - 1, 1)
    }
  })

  it('escapes a title and a name and leaves their one-letter words as typed', () => {
    let meeting = { ...MEETING, title: 'Co s <tím> & v "redakci"' }
    for (let notice of ALL) {
      let typed = { ...notice, meeting } as Notice
      if ('organiser' in typed) typed.organiser = { ...MARIE, name: 'Marie <b>Horáková</b>' }
      let { htmlBody, subject } = noticeEmail(typed)
      assert.ok(subject.includes(meeting.title))
      assert.ok(htmlBody.includes('Co s &lt;tím&gt; &amp; v &quot;redakci&quot;'))
      assert.ok(!htmlBody.includes('<tím>') && !htmlBody.includes('<b>Horáková'))
    }
  })

  it("sets no text colour but the button's, so dark mode has nothing to invert", () => {
    for (let notice of ALL) {
      let { htmlBody } = noticeEmail(notice)
      /* The button's cell and its link, each on its ground. */
      assert.equal(htmlBody.match(/(?<!-)color:/g)?.length, 2)
      assert.equal(htmlBody.match(/background-color:#7c3aed;color:#ffffff/g)?.length, 2)
    }
  })
})

describe('the parts of an e-mail', () => {
  it("are the kit's paragraphs, and a list indented where Outlook for Windows keeps it", () => {
    let { htmlBody } = noticeEmail(CHANGED)
    assert.ok(htmlBody.includes(emailParagraph('Dobrý den,')))
    assert.ok(htmlBody.includes(emailParagraph('Nový termín:', 'label')))
    assert.ok(htmlBody.includes(emailParagraph(`Přihlásíte se účtem ${LENKA}.`, 'small')))
    assert.match(htmlBody, /<ul style="margin:0 0 16px 18px;padding:0;/)
  })
})

describe('the invitation', () => {
  it('names who invites, the dates and the last day to vote', () => {
    assert.equal(noticeEmail(INVITATION).subject, 'Kdy můžete? Redakční rada · prosinec')
    says(
      INVITATION,
      'Dobrý den,',
      'Marie Horáková hledá termín schůzky Redakční rada · prosinec a zve vás. Navrhuje:',
      'út 1. prosince, 18:00–19:30 SEČ',
      'čt 3. prosince, 17:30–19:00 SEČ',
      'Hlasovat můžete do pátku 27. listopadu včetně.',
      'Hlasovat o termínech',
      `Přihlásíte se účtem ${LENKA}.`,
      'Tento e-mail se týká schůzky Redakční rada · prosinec, mezi jejíž pozvané patříte.',
    )
  })

  it('tells a guest whose link it is and when their data goes, and a member neither', () => {
    let guest = linesOf({ ...INVITATION, isGuest: true, to: PETR }).join('\n')
    let member = linesOf(INVITATION).join('\n')
    assert.match(guest, /Tento osobní odkaz platí jen pro vás/)
    assert.match(guest, /po otevření osobního odkazu požádat o účet @vednemesicnik\.cz/)
    assert.match(guest, /Schůzku i všechny hlasy smažeme rok po jejím skončení nebo zrušení\./)
    assert.doesNotMatch(guest, /Přihlásíte se/)
    assert.doesNotMatch(member, /osobní odkaz|smažeme|požádat o účet/)
  })
})

describe('the reminder', () => {
  it('says that the vote is missing, over the dates still to come', () => {
    let reminder: Notice = { ...INVITATION, kind: 'reminder' }
    assert.equal(noticeEmail(reminder).subject, 'Připomínka hlasování: Redakční rada · prosinec')
    says(
      reminder,
      'Marie Horáková hledá termín schůzky Redakční rada · prosinec. Zatím od vás nemáme hlas.',
      'Navržené termíny:',
      'út 1. prosince, 18:00–19:30 SEČ',
      'Hlasovat můžete do pátku 27. listopadu včetně.',
      'Hlasovat o termínech',
    )
    let one = { ...reminder, meeting: { ...MEETING, slots: MEETING.slots.slice(0, 1) } }
    assert.ok(linesOf(one).includes('Navržený termín:'))
  })
})

describe('the personal link again', () => {
  it('replaces the one before and asks for no vote, since voting may be over', () => {
    let notice: Notice = { ...INVITATION, isGuest: true, kind: 'link-again', to: PETR }
    assert.equal(
      noticeEmail(notice).subject,
      'Nový osobní odkaz na schůzku: Redakční rada · prosinec',
    )
    says(
      notice,
      'posíláme vám nový osobní odkaz na schůzku Redakční rada · prosinec, kterou organizuje Marie Horáková. Předchozí osobní odkaz už neplatí.',
      'Otevřít schůzku',
      'Tento osobní odkaz platí jen pro vás a pro tuto schůzku. Nepřeposílejte ho.',
    )
    assert.ok(!linesOf(notice).some((line) => /prosince|Hlasovat/.test(line)))
  })
})

describe('a date to vote on', () => {
  it('names the Prague clock as it runs on that day', () => {
    let meeting = { ...MEETING, slots: ['2027-03-27T18:00', '2027-03-28T18:00'] }
    says(
      { ...INVITATION, meeting },
      'so 27. března, 18:00–19:30 SEČ',
      'ne 28. března, 18:00–19:30 SELČ',
    )
  })
})

describe('the changed dates', () => {
  it('lists what was added and removed, with the vote that is gone', () => {
    says(
      CHANGED,
      'Marie Horáková mění navržené termíny schůzky Redakční rada · prosinec.',
      'Nový termín:',
      'út 8. prosince, 18:00–19:30 SEČ',
      'Odebraný termín:',
      'čt 3. prosince, 17:30–19:00 · hlasovali jste Když to bude nutné',
      'Váš hlas u ostatních termínů zůstává, jak jste ho poslali. Doplňte prosím hlas u nového termínu do pátku 27. listopadu včetně.',
      'Doplnit hlas',
    )
  })

  it('counts several dates and says nothing of a vote the reader did not have', () => {
    let start = '2026-12-09T18:00'
    says(
      {
        ...CHANGED,
        added: [...CHANGED.added, start],
        keepsVote: false,
        removed: [
          { start: '2026-12-01T18:00', vote: null },
          { start: '2026-12-03T17:30', vote: 'no' },
        ],
      },
      'Nové termíny:',
      'st 9. prosince, 18:00–19:30 SEČ',
      'Odebrané termíny:',
      'út 1. prosince, 18:00–19:30',
      'čt 3. prosince, 17:30–19:00 · hlasovali jste Nemůžu',
      'Doplňte prosím hlas u nových termínů do pátku 27. listopadu včetně.',
    )
  })

  it('leaves out an empty list, and asks for a vote only where a date was added', () => {
    let onlyRemoved = { ...CHANGED, added: [] }
    says(
      onlyRemoved,
      'Odebraný termín:',
      'Váš hlas u ostatních termínů zůstává, jak jste ho poslali.',
      'Otevřít schůzku',
    )
    assert.ok(!linesOf(onlyRemoved).includes('Nový termín:'))
    assert.ok(!linesOf({ ...CHANGED, removed: [] }).includes('Odebraný termín:'))
    assert.ok(!linesOf({ ...onlyRemoved, keepsVote: false }).some((line) => /hlas u/.test(line)))
  })
})

describe('the cancellation', () => {
  it('names the dates with the end each had', () => {
    assert.equal(noticeEmail(CANCELLED).subject, 'Zrušeno: Redakční rada · prosinec')
    says(
      CANCELLED,
      'Marie Horáková ruší schůzku Redakční rada · prosinec. Schůzka se nekoná a nemusíte nic dělat.',
      'Zrušený termín:',
      'út 1. prosince, 18:00–20:15',
      'Otevřít schůzku',
    )
  })

  it("says nothing of dates once every one has begun, and counts a guest's year from now", () => {
    let lines = linesOf({ ...CANCELLED, dates: [], isGuest: true, to: PETR })
    assert.ok(!lines.some((line) => /Zrušený|Zrušené|\d:\d/.test(line)))
    assert.ok(lines.some((line) => line.startsWith('Rok po zrušení smažeme')))
  })
})

describe('the confirmation of a vote from the open link', () => {
  it('says how the address came to it and what to do when it was not the reader', () => {
    assert.equal(noticeEmail(CONFIRMATION).subject, 'Potvrďte hlas · Redakční rada · prosinec')
    says(
      CONFIRMATION,
      'tuto adresu někdo zadal při hlasování o termínu schůzky Redakční rada · prosinec, kterou organizuje Marie Horáková.',
      'Potvrdit hlas',
      'Pokud jste formulář nevyplnili, e-mail smažte. Bez potvrzení se hlas z formuláře nezaznamená.',
      'Bez potvrzení smažeme jméno, e-mail i hlas z formuláře nejdřív týden po jeho odeslání. Zpravidla je smažeme v noci, až hlasování skončí a už ho nepůjde prodloužit.',
      'Po potvrzení smažeme schůzku i hlas rok po jejím skončení nebo zrušení. Jméno a e-mail z aplikace smažeme spolu s poslední schůzkou, na které jste mezi pozvanými.',
      'Tento e-mail byl odeslán, protože někdo zadal tuto adresu na stránce schůzky „Redakční rada · prosinec“.',
    )
    assert.ok(!linesOf(CONFIRMATION).some((line) => line.includes('mezi jejíž pozvané patříte')))
  })
})

describe('the e-mails to the organiser', () => {
  let [pickDate, warning] = ALL.slice(-2) as [Notice, Notice]

  it('asks for a date', () => {
    assert.equal(noticeEmail(pickDate).subject, 'Vyberte termín: Redakční rada · prosinec')
    says(
      pickDate,
      'hlasování o termínu schůzky Redakční rada · prosinec skončilo 27. 11. 2026. Vyberte termín a potvrďte ho.',
      'Nadcházející termín:',
      'út 1. prosince, 18:00–20:15',
      'Vybrat termín',
      `Přihlásíte se účtem ${MARIE.email}.`,
      'Tento e-mail dostáváte, protože organizujete schůzku Redakční rada · prosinec.',
    )
  })

  it('warns of the day the meeting is cancelled', () => {
    assert.equal(
      noticeEmail(warning).subject,
      'Plánované zrušení schůzky: Redakční rada · prosinec',
    )
    says(
      warning,
      'všechny navržené termíny schůzky Redakční rada · prosinec už uplynuly a žádný není potvrzený. Automatické zrušení schůzky je naplánované na středu 16. prosince. Nemusíte nic dělat.',
      'Otevřít schůzku',
    )
  })
})
