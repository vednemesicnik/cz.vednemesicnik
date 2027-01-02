import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'
import { type Database, eq, sql } from 'remix/data-table'

import { openDatabase } from '../../data/database.server.ts'
import { insertSentNotices } from '../../data/filler-rows.server.ts'
import { NOTICES_PER_DAY } from '../../data/meetings.server.ts'
import {
  calendarEvents,
  type CalendarEventsRow,
  invitees,
  meetings,
  type MeetingsRow,
  slots,
  votes,
} from '../../data/schema.generated.ts'
import type { MeetingState } from '../../domain/meeting-state.ts'
import { now, pragueDate } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { EVA, JAKUB, MARIE, startTestApp, type TestApp } from '../../test-app.server.ts'

import { MEET_FIELD } from './confirm-dialog.tsx'

/*
 * What the tests of the meetings' actions do in the app: sign in, create a meeting, vote, confirm a
 * date, send the edit form. Every step works in `testApp`, the app of the running test.
 */

/** The app of the running test; every test file has a process, and so an app, of its own. */
export let testApp: TestApp

/** Starts `testApp`, with `name` in its database's file name. */
export async function startMeetings(name: string): Promise<void> {
  testApp = await startTestApp(name)
}

export type Browser = ReturnType<TestApp['browser']>

export const RADA = 'redakcni-rada@vednemesicnik.test'
export const GUEST = 'ondra.cerny@external.test'
export const KAREL = 'karel.cerny@vednemesicnik.test'
export const WEB = 'web@vednemesicnik.test'

/** Days from today in Prague, as a date field sends them. */
export function inDays(days: number): string {
  return pragueDate(now()).add({ days }).toString()
}

/** Jakub, a member of Výbor spolku, which Marie lists as an organiser group first. */
export async function organiser(): Promise<Browser> {
  let marie = testApp.browser()
  await marie.signIn(MARIE)
  let token = await marie.csrfToken(routes.settings.index.href())
  await marie.post(routes.settings.addAccess.href(), {
    _csrf: token,
    email: 'vybor@vednemesicnik.test',
    kind: 'group',
  })
  let jakub = testApp.browser()
  await jakub.signIn(JAKUB)
  return jakub
}

export async function signedIn(account = EVA): Promise<Browser> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return browser
}

/** Sends _Nová schůzka_ as the page draws it, with whatever `fields` change. */
export async function create(
  browser: Browser,
  fields: Record<string, string | string[]> = {},
): Promise<Response> {
  let html = await (await browser.get(routes.meetings.new.href())).text()
  let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
  let submission = /name="submission" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
  return browser.post(routes.meetings.create.href(), {
    _csrf: csrf,
    deadline: inDays(5),
    duration: '90',
    group: RADA,
    invitee: [KAREL, GUEST],
    slot_day: [inDays(7), inDays(14)],
    slot_time: ['18:00', '18:00'],
    submission,
    title: 'Redakční rada · prosinec',
    votes_visible: 'on',
    ...fields,
  })
}

export function keyOf(response: Response): string {
  let location = response.headers.get('Location') ?? ''
  return /^\/m\/([A-Za-z0-9_-]+)$/.exec(location)?.[1] ?? ''
}

/** Runs `run` on the test app's database: rows read, a link removed. */
export async function onDatabase<Result>(
  run: (database: Database) => Promise<Result>,
): Promise<Result> {
  let opened = openDatabase(testApp.databaseFile)
  try {
    return await run(opened.database)
  } finally {
    await opened.close()
  }
}

/** The addresses the meeting invites, in the order they were added. */
export async function inviteeEmails(key: string): Promise<string[]> {
  return onDatabase(async (database) => {
    let found = await database.exec(
      sql`SELECT * FROM invitees WHERE meeting_key = ${key} ORDER BY rowid`,
    )
    return readTableRows(invitees, found).map((invitee) => invitee.email)
  })
}

/** The dates of the vote form: on the meeting's page, or at the organiser's own address (`14a`). */
export async function slotIdsOf(browser: Browser, key: string): Promise<string[]> {
  for (let href of [routes.meetings.show.href({ key }), routes.meetings.editVote.href({ key })]) {
    let html = await (await browser.get(href)).text()
    let ids = [
      ...new Set([...html.matchAll(/name="slot-([a-z0-9]+)"/g)].map((match) => String(match[1]))),
    ]
    if (ids.length > 0) return ids
  }
  return []
}

/** Sends a vote as the page draws it: a choice per date in `values`, by the dates' order. */
export async function vote(
  browser: Browser,
  key: string,
  values: (string | null)[],
): Promise<Response> {
  let ids = await slotIdsOf(browser, key)
  let token = await browser.csrfToken(routes.meetings.show.href({ key }))
  let fields: Record<string, string> = { _csrf: token }
  ids.forEach((id, index) => {
    let value = values[index]
    if (value !== null && value !== undefined) fields[`slot-${id}`] = value
  })
  return browser.post(routes.meetings.vote.href({ key }), fields)
}

/** Every vote of the meeting, by the voter's address and the date. */
export async function votesOf(
  key: string,
): Promise<{ email: string; startsAt: string; value: string }[]> {
  return onDatabase((database) =>
    database
      .query(votes)
      .join(invitees, eq(invitees.id, votes.invitee_id))
      .join(slots, eq(slots.id, votes.slot_id))
      .where(eq(invitees.meeting_key, key))
      .orderBy(invitees.email)
      .orderBy(slots.starts_at)
      .select({ email: invitees.email, startsAt: slots.starts_at, value: votes.value })
      .all(),
  )
}

/** The path of the guest's newest link to the meeting `key`. */
export function guestLinkPath(key: string): string {
  let notice = [...testApp.notices.outbox]
    .reverse()
    .find((each) => each.to === GUEST && each.meeting.key === key)
  return notice === undefined ? '' : new URL(notice.link).pathname
}

/** A browser that opened the guest's link and keeps the meeting cookie. */
export async function guestBrowser(key: string): Promise<Browser> {
  let guest = testApp.browser()
  let opened = await guest.get(guestLinkPath(key))
  assert.equal(opened.status, 303)
  assert.equal(opened.headers.get('Location'), `/m/${key}`)
  return guest
}

/** Changes the meeting's row: a deadline moved into the past, another state. */
export async function setMeeting(key: string, changes: Partial<MeetingsRow>): Promise<void> {
  await onDatabase((database) => database.update(meetings, { key }, changes))
}

export async function setDeadline(key: string, deadline: string): Promise<void> {
  await setMeeting(key, { deadline })
}

/** Changes the rows of the meeting's events. */
export async function setEvent(key: string, changes: Partial<CalendarEventsRow>): Promise<void> {
  await onDatabase((database) =>
    database.updateMany(calendarEvents, changes, { where: { meeting_key: key } }),
  )
}

/** Moves the meeting's event to yesterday, 18:00–19:30, so that the meeting is over. */
export async function endEvent(key: string): Promise<void> {
  await setEvent(key, { ends_at: yesterday('19:30'), starts_at: yesterday() })
}

/** Moves the proposed date `slot` to `startsAt`, yesterday unless told otherwise. */
export async function moveSlot(slot: string, startsAt = yesterday()): Promise<void> {
  await onDatabase((database) => database.update(slots, slot, { starts_at: startsAt }))
}

/**
 * A sentence as the page writes it, without what only keeps a line from breaking: `tied`'s spaces
 * are plain ones and the word joiner of a meeting's hours is left out.
 */
export function plain(sentence: string): string {
  return sentence.replaceAll('\u00a0', ' ').replaceAll('\u2060', '')
}

/** Yesterday at 18:00 on the association's clock, as a slot or an event stores it. */
export function yesterday(hour = '18:00'): string {
  return `${pragueDate(now()).subtract({ days: 1 })}T${hour}`
}

export async function stateOf(key: string): Promise<MeetingState | undefined> {
  return onDatabase(async (database) => (await database.find(meetings, { key }))?.state)
}

/**
 * Sends `14c` for the date `slot` of the meeting, with Meet unless told otherwise, from the
 * dialog: the meeting's page would first finish a confirmation still pending.
 */
export async function confirmDate(
  browser: Browser,
  key: string,
  slot: string,
  hasMeet = true,
  from = routes.meetings.askConfirm.href({ key, slot: String(slot) }),
): Promise<Response> {
  let csrf = await browser.csrfToken(from)
  return browser.post(routes.meetings.confirm.href({ key, slot: String(slot) }), {
    _csrf: csrf,
    ...(hasMeet ? { [MEET_FIELD]: 'on' } : {}),
  })
}

/** What the form that posts to `action` would send untouched, read from the page. */
export function drawnFields(html: string, action: string): Record<string, string[]> {
  let form = html.slice(html.indexOf(`action="${action}"`))
  form = form.slice(0, form.indexOf('</form>'))
  let fields: Record<string, string[]> = {}
  let attribute = (tag: string, name: string) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1]
  for (let [tag] of form.matchAll(/<input[^>]*>/g)) {
    let name = attribute(tag, 'name')
    let type = attribute(tag, 'type')
    if (name === undefined || / disabled[ />]/.test(tag)) continue
    if ((type === 'checkbox' || type === 'radio') && !/ checked[ />]/.test(tag)) continue
    ;(fields[name] ??= []).push(attribute(tag, 'value') ?? (type === 'checkbox' ? 'on' : ''))
  }
  for (let [, attributes = '', text = ''] of form.matchAll(/<textarea([^>]*)>([^<]*)</g)) {
    let name = / name="([^"]*)"/.exec(attributes)?.[1]
    if (name !== undefined) fields[name] = [text.replace(/^\n/, '')]
  }
  return fields
}

/** _Upravit schůzku_ as it is drawn now. */
export async function openEdit(browser: Browser, key: string): Promise<Record<string, string[]>> {
  let html = await (await browser.get(routes.meetings.edit.href({ key }))).text()
  return drawnFields(html, routes.meetings.saveEdit.href({ key }))
}

/** Sends the edit form `drawn` with `changes` in it. */
export function saveEdit(
  browser: Browser,
  key: string,
  drawn: Record<string, string[]>,
  changes: Record<string, string | string[]> = {},
): Promise<Response> {
  return browser.post(routes.meetings.saveEdit.href({ key }), { ...drawn, ...changes })
}

/** Sends _Pozvat další_ with `fields`. */
export async function invite(
  browser: Browser,
  key: string,
  fields: Record<string, string | string[]>,
): Promise<Response> {
  let csrf = await browser.csrfToken(routes.home.href())
  return browser.post(routes.meetings.sendInvite.href({ key }), { _csrf: csrf, ...fields })
}

/** Fills the organiser's day with e-mails until `left` remain. */
export async function leaveEmails(key: string, left: number): Promise<void> {
  let count = NOTICES_PER_DAY - left - testApp.notices.outbox.length
  await onDatabase((database) =>
    insertSentNotices(database, {
      at: now(),
      count,
      key,
      kind: 'invitation',
      organiser: JAKUB.email,
    }),
  )
}

/** Waits for what a page left to the background, an e-mail to a guest. */
export async function eventually(isDone: () => boolean): Promise<void> {
  let until = performance.now() + 2000
  while (!isDone()) {
    assert.ok(performance.now() < until, 'it happened within two seconds')
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

/** Whether `html` has `sentence`, both read through `plain`. */
export function assertSays(html: string, sentence: string): void {
  assert.ok(plain(html).includes(plain(sentence)), `the page says: ${plain(sentence)}`)
}

/** A guest's vote as the page draws it, with the name field. */
export async function guestVote(
  browser: Browser,
  key: string,
  values: string[],
  name: string,
): Promise<Response> {
  let ids = await slotIdsOf(browser, key)
  let token = await browser.csrfToken(routes.meetings.show.href({ key }))
  let fields: Record<string, string> = { _csrf: token, name }
  ids.forEach((id, index) => {
    fields[`slot-${id}`] = values[index] ?? 'yes'
  })
  return browser.post(routes.meetings.vote.href({ key }), fields)
}

/** _Poslat odkaz znovu_ for `email` from the choice card. */
export async function requestLink(browser: Browser, key: string, email: string): Promise<Response> {
  let show = routes.meetings.show.href({ key })
  // The card after a request carries no form; the next visit shows the choice again.
  let token = (await browser.csrfToken(show)) || (await browser.csrfToken(show))
  return browser.post(routes.meetings.requestLink.href({ key }), { _csrf: token, email })
}

export async function setState(key: string, state: MeetingState): Promise<void> {
  await setMeeting(key, { state })
}

/** The meeting's newest event. */
export async function eventRowOf(key: string): Promise<CalendarEventsRow | undefined> {
  return onDatabase(async (database) => {
    let found = await database.exec(
      sql`SELECT * FROM calendar_events WHERE meeting_key = ${key} ORDER BY rowid DESC LIMIT 1`,
    )
    return readTableRows(calendarEvents, found)[0]
  })
}

/** `count` members on the domain, none of them the organiser. */
export function members(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `clen-${index + 1}@vednemesicnik.test`)
}

/** Every row of every table but when a session was last used, to tell that nothing was written. */
export async function dump(): Promise<string> {
  return onDatabase(async (database) => {
    let tables = await database.exec(
      sql`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`,
    )
    let rows: unknown[] = []
    for (let { name } of tables.rows ?? []) {
      let table = String(name)
      rows.push([table, (await database.exec(`SELECT * FROM "${table}"`)).rows])
    }
    return JSON.stringify(rows, (name, value: unknown) =>
      name === 'last_seen_at' ? undefined : value,
    )
  })
}
