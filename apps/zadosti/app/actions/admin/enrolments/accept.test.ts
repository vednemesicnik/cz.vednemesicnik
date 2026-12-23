import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readDialogReturn } from '@vednemesicnik/server-kit/fixtures/dialog-return.ts'
import { describe, it } from 'remix/test'

import { enrolmentDetails, requests } from '../../../data/schema.generated.ts'
import {
  enrol,
  enrolmentId,
  EVA,
  JAN,
  startEnrolments,
  wordsOf,
} from '../../../fixtures/enrolments.ts'
import type { QueueApp } from '../../../fixtures/queue-app.ts'
import {
  createFakeRoster,
  type FakeRoster,
  type FakeRosterPerson,
} from '../../../roster/fake-roster.server.ts'
import type { Roster } from '../../../roster/roster.server.ts'
import { routes } from '../../../routes.ts'

const { enrolments, requests: pages } = routes.admin
const EDITOR = 'Redaktorka/redaktor'

const SAME_PERSON: FakeRosterPerson = {
  emails: [JAN.email],
  isInNewsroom: false,
  joinedOn: Temporal.PlainDate.from('2023-09-01'),
  leftOn: Temporal.PlainDate.from('2026-06-30'),
  name: 'Jan Kovář',
  roles: [EDITOR],
}
const NAMESAKE: FakeRosterPerson = {
  ...SAME_PERSON,
  emails: ['jan@external.test'],
  isInNewsroom: true,
  leftOn: null,
}

/** Whoever has the applicant's address, under another name. */
const OTHER_NAME: FakeRosterPerson = { ...SAME_PERSON, name: 'Honza Kovářů' }

type Meeting = {
  browser: Awaited<ReturnType<QueueApp['signedIn']>>
  fake: FakeRoster
  id: string
  /** Opens the dialog and sends it as it stands, with what `choose` fills in. */
  send(choose?: { person?: string; roles?: readonly string[] }): Promise<Response>
  zadosti: QueueApp
}

/** An enrolment of `JAN`, an editor-in-chief at its page and a roster with `people` on it. */
async function meeting(
  people: readonly FakeRosterPerson[],
  test: (met: Meeting) => Promise<void>,
  wrap: (roster: Roster) => Roster = (roster) => roster,
): Promise<void> {
  let fake = createFakeRoster(people)
  let zadosti = await startEnrolments({ roster: wrap(fake.roster) })
  try {
    await enrol(zadosti)
    let id = await enrolmentId(zadosti)
    let browser = await zadosti.signedIn(EVA)
    await test({
      browser,
      fake,
      id,
      async send({ person, roles = [] } = {}) {
        let page = await (await browser.get(enrolments.askAccept.href({ id }))).text()
        return browser.post(enrolments.accept.href({ id }), {
          ...formOf(page),
          ...(person === undefined ? {} : { person }),
          role: roles.map((name) => roleId(page, name)),
        })
      },
      zadosti,
    })
  } finally {
    await zadosti.stop()
  }
}

/** The dialog's hidden fields. */
function formOf(page: string): Record<string, string | string[]> {
  let fields: Record<string, string[]> = {}
  for (let [, name, value] of page.matchAll(/<input name="(\w+)" type="hidden" value="([^"]*)"/g)) {
    ;(fields[name!] ??= []).push(value!)
  }
  return { ...fields, _csrf: fields._csrf?.[0] ?? '' }
}

/** The value of the choice whose words start with `label`. */
function valueOf(page: string, name: string, label: string): string {
  for (let [tag, rest] of [...page.matchAll(/<input[^>]*>/g)].map(
    (match) => [match[0], page.slice(match.index + match[0].length)] as const,
  )) {
    if (!tag.includes(`name="${name}"`) || tag.includes('hidden')) continue
    if (rest.replace(/<[^>]+>/g, '').startsWith(label)) return /value="([^"]*)"/.exec(tag)![1]!
  }
  throw new Error(`The page has no choice ${label}`)
}

function roleId(page: string, label: string): string {
  return valueOf(page, 'role', label)
}

function stateOf({ database }: QueueApp, id: string) {
  return database.find(requests, id)
}

function attemptOf({ database }: QueueApp, id: string) {
  return database.findOne(enrolmentDetails, { where: { request_id: id } })
}

function decisionMails({ mailer }: QueueApp) {
  return mailer.sent.filter(({ subject }) => subject === 'Vaše přihláška do redakce')
}

describe('accepting an enrolment', () => {
  it('writes a new person to the roster, then the decision, then sends the e-mail', () =>
    meeting([], async ({ browser, fake, id, send, zadosti }) => {
      let dialog = await wordsOf(await browser.get(enrolments.askAccept.href({ id })))
      assert.match(dialog, /není nikdo se stejným jménem ani e-mailem\. Vznikne nový záznam/)
      assert.match(dialog, /Do hodiny bude jméno na webu u každé vybrané role\./)

      let sent = await send({ roles: [EDITOR] })
      assert.equal(sent.status, 303)
      assert.equal(sent.headers.get('Location'), pages.show.href({ id }))
      assert.deepEqual(fake.accepted, [
        {
          acceptedBy: { email: EVA.email, name: EVA.name },
          email: JAN.email,
          name: 'Jan Kovář',
          personId: null,
          requestId: id,
          roleIds: fake.accepted[0]?.roleIds,
          seenPersonIds: [],
        },
      ])
      assert.deepEqual(fake.people[0]?.roles, [EDITOR])

      let page = await wordsOf(await browser.get(pages.show.href({ id })))
      assert.match(page, /Rozhodnutí o přijetí je zapsané a e-mail byl odeslán\./)
      assert.match(page, /Role vybrané při přijetí Redaktorka\/redaktor/)
      assert.match(page, /V soupisce nový záznam/)
      assert.match(page, /Rozhodnuto o přijetí do redakce/)
      assert.doesNotMatch(page, /Přijmout do redakce|Opravit jméno/)

      let [mail, ...others] = decisionMails(zadosti)
      assert.deepEqual(others, [])
      assert.equal(mail?.to, JAN.email)
      assert.equal(mail?.replyTo, 'redakce@vednemesicnik.test')
      assert.match(mail?.htmlBody ?? '', /Redaktorka\/redaktor/)
    }))

  it('has the form that opened the dialog, and a heading, for the focus once it is closed', () =>
    meeting([], async ({ browser, id }) => {
      let page = await (await browser.get(pages.show.href({ id }))).text()
      assert.deepEqual(readDialogReturn(page, enrolments.askAccept.href({ id })), {
        hasHeading: true,
        isDrawn: true,
        openers: ['form'],
      })
    }))

  it('asks for a role and writes nothing without one', () =>
    meeting([], async ({ fake, id, send, zadosti }) => {
      let refused = await send()
      assert.equal(refused.status, 422)
      assert.match(await wordsOf(refused), /Role Vyberte aspoň jednu roli\./)
      assert.deepEqual(fake.accepted, [])
      assert.equal((await stateOf(zadosti, id))?.done_at, null)
    }))

  it('says the only person it can be, with the day they left', () =>
    meeting([SAME_PERSON], async ({ browser, fake, id, send }) => {
      let dialog = await wordsOf(await browser.get(enrolments.askAccept.href({ id })))
      assert.match(dialog, /Stejné jméno i stejný e-mail v soupisce redakce/)
      assert.match(dialog, /Mimo redakci od 30\. 6\. 2026\. Přijetím se vrátí\./)
      assert.doesNotMatch(dialog, /Koho přijímáte|Nový člověk/)

      await send({ roles: ['Korektorka/korektor'] })
      assert.equal(fake.people.length, 1)
      assert.equal(fake.people[0]?.isInNewsroom, true)
      let page = await wordsOf(await browser.get(pages.show.href({ id })))
      assert.match(page, /V soupisce návrat do redakce/)
    }))

  it('warns that the address is somebody’s of another name, and accepts them', () =>
    meeting([{ ...NAMESAKE, isInNewsroom: false }, OTHER_NAME], async (met) => {
      let { browser, fake, id, send } = met
      let html = await (await browser.get(enrolments.askAccept.href({ id }))).text()
      let dialog = await wordsOf(new Response(html))
      assert.match(dialog, /Stejný e-mail, jiné jméno/)
      assert.match(dialog, /Jméno v přihlášce Jan Kovář Jméno v soupisce Honza Kovářů/)
      assert.match(
        dialog,
        /Stejné jméno jako v přihlášce, bez tohoto e-mailu Jan Kovář Mimo redakci/,
      )
      /* Of the one who is accepted, never of the namesake. */
      assert.equal(dialog.match(/Přijetím se vrátí/g)?.length, 1)
      assert.match(dialog, /Otevřít soupisku v Publikaci/)
      assert.match(html, /<div autofocus[^>]*tabindex="-1"/i)
      assert.doesNotMatch(dialog, /Koho přijímáte|Nový člověk/)

      let refused = await (await send()).text()
      assert.match(refused, /<input[^>]*autofocus[^>]*name="role"|name="role"[^>]*autofocus/)
      assert.doesNotMatch(refused, /<div autofocus/)

      await send({ roles: ['Korektorka/korektor'] })
      assert.deepEqual(
        fake.people.map(({ isInNewsroom, name }) => [name, isInNewsroom]),
        [
          ['Jan Kovář', false],
          ['Honza Kovářů', true],
        ],
      )
      let page = await wordsOf(await browser.get(pages.show.href({ id })))
      assert.match(page, /V soupisce návrat do redakce/)
      assert.match(page, /Jméno v soupisce Honza Kovářů/)
    }))

  it('accepts nobody from a dialog whose address got another owner meanwhile', () =>
    meeting([NAMESAKE, OTHER_NAME], async ({ browser, fake, id }) => {
      let page = await (await browser.get(enrolments.askAccept.href({ id }))).text()
      let owner = fake.people.find(({ name }) => name === OTHER_NAME.name)!
      owner.emails = ['honza@external.test']
      let answer = await browser.post(enrolments.accept.href({ id }), {
        ...formOf(page),
        role: roleId(page, EDITOR),
      })
      let words = await wordsOf(answer)
      assert.match(words, /Soupiska se mezitím změnila/)
      assert.match(words, /Koho přijímáte/)
      assert.deepEqual(fake.accepted, [])
    }))

  it('asks which person it is, and takes a member with no new role', () =>
    meeting([NAMESAKE], async ({ browser, fake, id, send }) => {
      let page = await (await browser.get(enrolments.askAccept.href({ id }))).text()
      assert.match(page.replaceAll('\u00a0', ' '), /Koho přijímáte/)
      assert.match(page, /jan<wbr/)

      let unchosen = await send({ roles: [EDITOR] })
      assert.equal(unchosen.status, 422)
      assert.match(await wordsOf(unchosen), /Vyberte, koho přijímáte\./)

      let person = valueOf(page, 'person', 'Jan')
      assert.equal((await send({ person })).status, 303)
      assert.equal(fake.accepted.at(-1)?.personId, person)
      assert.match(
        await wordsOf(await browser.get(pages.show.href({ id }))),
        /Role vybrané při přijetí žádná V soupisce pokračování v redakci/,
      )
    }))

  it('writes nothing when somebody else matches than the dialog showed', () =>
    meeting([NAMESAKE], async ({ browser, fake, id, zadosti }) => {
      let page = await (await browser.get(enrolments.askAccept.href({ id }))).text()
      let changed = await browser.post(enrolments.accept.href({ id }), {
        ...formOf(page),
        person: 'new',
        role: roleId(page, EDITOR),
        seen: [],
      })
      assert.equal(changed.status, 200)
      let html = await changed.text()
      assert.match(html.replaceAll('\u00a0', ' '), /Soupiska se mezitím změnila/)
      assert.match(html, /<input[^>]*checked[^>]*name="role"|<input[^>]*name="role"[^>]*checked/)
      assert.doesNotMatch(html, /<input[^>]*checked[^>]*name="person"/)
      assert.deepEqual(fake.accepted, [])
      assert.equal((await attemptOf(zadosti, id))?.attempted_at, null)
    }))

  it('stays waiting, and not unconfirmed, after Publikace refused it or found it changed', () =>
    meeting([], async ({ fake, id, send, zadosti }) => {
      fake.setMode('refused')
      let refused = await send({ roles: [EDITOR] })
      assert.equal(refused.status, 200)
      assert.match(await wordsOf(refused), /Přijetí se nezapsalo Zkuste to znovu\./)
      assert.equal((await attemptOf(zadosti, id))?.attempted_at, null)

      fake.setMode('changed')
      assert.match(await wordsOf(await send({ roles: [EDITOR] })), /Soupiska se mezitím změnila/)
      assert.equal((await attemptOf(zadosti, id))?.attempted_at, null)
      assert.equal((await stateOf(zadosti, id))?.done_at, null)
      assert.deepEqual(decisionMails(zadosti), [])
    }))

  it('cannot be decided while the roster does not answer', () =>
    meeting([], async ({ browser, fake, id }) => {
      fake.setMode('silent')
      let dialog = await browser.get(enrolments.askAccept.href({ id }))
      assert.equal(dialog.status, 200)
      let words = await wordsOf(dialog)
      assert.match(words, /Přijmout teď nejde Bez odpovědi Publikace nelze ověřit/)
      assert.match(words, /Zkusit znovu/)
    }))

  it('keeps the decision when its e-mail fails, and sends it again with the roles', () =>
    meeting([], async ({ browser, id, send, zadosti }) => {
      zadosti.mailer.fail(true)
      await send({ roles: [EDITOR] })
      let page = await wordsOf(await browser.get(pages.show.href({ id })))
      assert.match(page, /ale e-mail se nepodařilo odeslat\./)
      assert.match(page, /E-mail o přijetí do redakce se nepodařilo odeslat Rozhodnutí platí\./)

      zadosti.mailer.fail(false)
      let _csrf = await browser.csrfToken(pages.show.href({ id }))
      await browser.post(pages.resendMail.href({ id }), { _csrf })
      assert.match(
        await wordsOf(await browser.get(pages.show.href({ id }))),
        /E-mail o přijetí do redakce byl odeslán\./,
      )
      assert.match(decisionMails(zadosti).at(-1)?.htmlBody ?? '', /Redaktorka\/redaktor/)
    }))
})

describe('an acceptance Publikace did not confirm', () => {
  it('waits with a mark, and finishes with what the roster wrote', () =>
    meeting([], async ({ browser, fake, id, send, zadosti }) => {
      fake.setMode('silent-after-write')
      await send({ roles: [EDITOR] })
      let page = await wordsOf(await browser.get(pages.show.href({ id })))
      assert.match(page, /Přijetí se nepodařilo potvrdit\./)
      assert.match(page, /Přijetí není potvrzené Dokončete přijetí\. Druhý záznam nevznikne\./)
      assert.match(page, /Publikace přijetí nepotvrdila/)
      assert.doesNotMatch(page, /Opravit jméno/)
      assert.match(
        await wordsOf(await browser.get('/requests?kind=enrolment')),
        /Přijetí není potvrzené/,
      )
      assert.deepEqual(decisionMails(zadosti), [])

      fake.setMode('answers')
      let dialog = await browser.get(enrolments.askAccept.href({ id }))
      let html = await dialog.text()
      let words = await wordsOf(new Response(html))
      assert.match(words, /Publikace už přijetí z \d+\. \d+\. \d+ ve? \d+:\d+ zapsala\./)
      assert.match(words, /Role vybrané při přijetí: Redaktorka\/redaktor/)

      await browser.post(enrolments.accept.href({ id }), formOf(html))
      assert.equal(fake.accepted.length, 1)
      assert.equal(fake.people.length, 1)
      assert.match(
        await wordsOf(await browser.get(pages.show.href({ id }))),
        /Rozhodnutí o přijetí je zapsané a e-mail byl odeslán\./,
      )
      assert.equal(decisionMails(zadosti).length, 1)
    }))

  it('is chosen again when it had not been written', () =>
    meeting([], async ({ browser, fake, id, send, zadosti }) => {
      fake.setMode('silent-before-write')
      await send({ roles: [EDITOR] })
      fake.setMode('silent')
      assert.match(
        await wordsOf(await browser.get(enrolments.askAccept.href({ id }))),
        /Publikace znovu neodpověděla\./,
      )

      fake.setMode('refused')
      assert.match(
        await wordsOf(await browser.get(enrolments.askAccept.href({ id }))),
        /Dokončit přijetí Přijetí se napoprvé nezapsalo Vyberte znovu, co se má zapsat\./,
      )
      /* A refusal says nothing of the attempt before it. */
      await send({ roles: [EDITOR] })
      assert.notEqual((await attemptOf(zadosti, id))?.attempted_at, null)

      fake.setMode('answers')
      assert.equal((await send({ roles: [EDITOR] })).status, 303)
      assert.equal(fake.people.length, 1)
      assert.notEqual((await stateOf(zadosti, id))?.done_at, null)
    }))

  it('wins over a later choice, which the page says', () =>
    meeting([], async ({ browser, fake, id, send }) => {
      fake.setMode('silent-before-write')
      await send({ roles: [EDITOR] })
      fake.setMode('answers')
      let page = await (await browser.get(enrolments.askAccept.href({ id }))).text()
      /* The first call arrives only now, after the dialog was opened. */
      await fake.roster.accept(fake.accepted[0]!)

      await browser.post(enrolments.accept.href({ id }), {
        ...formOf(page),
        role: roleId(page, 'Korektorka'),
      })
      let words = await wordsOf(await browser.get(pages.show.href({ id })))
      assert.match(words, /Platí přijetí z .+ Nový výběr se nepoužil\./)
      assert.match(words, /Role vybrané při přijetí Redaktorka\/redaktor/)
      assert.equal(fake.people.length, 1)
    }))

  it('cannot be finished once the person is erased from the roster', () =>
    meeting([], async ({ browser, fake, id, send }) => {
      fake.setMode('silent-after-write')
      await send({ roles: [EDITOR] })
      fake.setMode('answers')
      fake.eraseAccepted()
      let words = await wordsOf(await browser.get(enrolments.askAccept.href({ id })))
      assert.match(words, /Dokončit přijetí nejde Můžete už jen zvolit Nepřijmout\./)
      assert.doesNotMatch(words, /Zkusit znovu/)
    }))
})

describe('two decisions at once', () => {
  it('accepts once, and tells whoever came second that it is decided', () => {
    let asked = Promise.withResolvers<void>()
    return meeting(
      [],
      async ({ browser, fake, id, zadosti }) => {
        let page = await (await browser.get(enrolments.askAccept.href({ id }))).text()
        let _csrf = await browser.csrfToken(enrolments.askAccept.href({ id }))
        let fields = { ...formOf(page), _csrf, role: roleId(page, EDITOR) }
        let acceptance = browser.post(enrolments.accept.href({ id }), fields)
        await asked.promise
        let refusal = browser.post(enrolments.refuse.href({ id }), {
          _csrf,
          reason: 'Je nás dost.',
        })
        let answers = await Promise.all([acceptance, refusal])
        assert.deepEqual(
          answers.map(({ status }) => status),
          [303, 303],
        )
        assert.equal(fake.accepted.length, 1)
        let request = await stateOf(zadosti, id)
        assert.notEqual(request?.done_at, null)
        assert.equal(request?.declined_at, null)
        assert.equal(decisionMails(zadosti).length, 1)
      },
      /* Slow enough for the second decision to arrive meanwhile. */
      (roster) => ({
        ...roster,
        async accept(question) {
          asked.resolve()
          await new Promise((resolve) => setTimeout(resolve, 100))
          return roster.accept(question)
        },
      }),
    )
  })
})
