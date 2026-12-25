import { html } from 'remix/html-template'

import type { FakeCalendar, FakeCalendarMode } from './calendar/fake-calendar.server.ts'
import { FAKE_DIRECTORY } from './directory/fake-directory.server.ts'
import { choiceList } from '@vednemesicnik/server-kit/fake-controls.server.ts'
import { CONTROLS_PATH } from './fake-controls.server.ts'

/*
 * The calendars on the fake app's controls: how they answer, the events of the association's
 * calendar, and what each member has in their own.
 */

const CALENDAR_MODES: readonly { key: FakeCalendarMode; label: string }[] = [
  { key: 'answers', label: 'Creates, changes, strips and deletes every event' },
  { key: 'refuses', label: 'Refuses to create, change, strip or delete an event' },
  { key: 'loses', label: 'Creates, changes, strips or deletes the event and loses the answer' },
  { key: 'drops', label: 'Loses the request, and creates, changes, strips or deletes nothing' },
  { key: 'unavailable', label: 'Does not answer (unavailable)' },
]

/** What the controls can do to an event, as a manager of it would in Google Calendar. */
const EVENT_CHANGES: Readonly<Record<string, Temporal.DurationLike | null>> = {
  delete: null,
  'day-later': { days: 1 },
  'hour-later': { hours: 1 },
}

/** The event change that rewrites its title, as a manager of the calendar would. */
const RENAME = 'rename'

/** How long free/busy takes; a page waits two seconds for it. */
const BUSY_DELAYS: readonly { key: string; label: string }[] = [
  { key: '0', label: 'Answers at once' },
  { key: '5000', label: 'Answers after 5 seconds' },
]

function eventChange(id: string, change: string, label: string) {
  return html`<form method="post" action="${CONTROLS_PATH}/calendar/event">
    <input type="hidden" name="id" value="${id}" />
    <input type="hidden" name="change" value="${change}" />
    <button type="submit">${label}</button>
  </form>`
}

/** How an event went: by hand, or by the app with or without Google's e-mail to the guests. */
function deletion(isDeleteTold: boolean | null): string {
  if (isDeleteTold === null) return 'deleted by hand'
  return isDeleteTold ? 'deleted, guests told' : 'deleted, nobody told'
}

/** The association's calendar, and below it everybody's own. */
export function calendarSection(calendar: FakeCalendar) {
  let events = [...calendar.events].reverse().map(
    ({ asked, attendees, changes, isDeleted, isDeleteTold, isStripped, stored, texts }) =>
      html`<tr id="event-${stored.eventId}">
        <td>${texts.title}</td>
        <td>
          ${stored.start.toString({ smallestUnit: 'minute' })}–${stored.end.toPlainTime().toString({ smallestUnit: 'minute' })}
        </td>
        <td>${texts.place}</td>
        <td style="white-space: pre-line">${texts.description}</td>
        <td>
          ${attendees.join(', ')}
          ${isStripped ? html`<br /><strong>stripped by the retention, nobody told</strong>` : ''}
        </td>
        <td>${stored.meetLink === null ? 'no' : html`<code>${stored.meetLink}</code>`}</td>
        <td>${asked.guestsCanSeeOtherGuests ? 'yes' : 'no'}</td>
        <td>${String(changes)}</td>
        <td>
          ${
            isDeleted
              ? html`<strong>${deletion(isDeleteTold)}</strong>`
              : [
                  eventChange(stored.eventId, 'hour-later', 'An hour later'),
                  eventChange(stored.eventId, 'day-later', 'A day later'),
                  eventChange(stored.eventId, RENAME, 'Rename by hand'),
                  eventChange(stored.eventId, 'delete', 'Delete'),
                ]
          }
        </td>
      </tr>`,
  )
  return html`<section>
    <h2>Calendar</h2>
    <p>
      The picked calendar, where a confirmed date becomes an event. Moving, renaming or deleting an
      event here is what a manager of the calendar would do in Google Calendar; the app notices a
      move or a deletion when the meeting is opened next, and reads back only the description, when
      the retention strips the event.
    </p>
    <ul>
      ${choiceList(`${CONTROLS_PATH}/calendar`, 'mode', CALENDAR_MODES, calendar.mode)}
    </ul>
    <h3>Events</h3>
    ${
      events.length === 0
        ? html`<p>No event yet.</p>`
        : html`<table>
            <thead>
              <tr>
                <th>Title</th>
                <th>When</th>
                <th>Place</th>
                <th>Description</th>
                <th>Attendees</th>
                <th>Meet</th>
                <th>Guests see each other</th>
                <th>Changes Google told of</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${events}
            </tbody>
          </table>`
    }
    ${personalCalendars(calendar)}
  </section>`
}

/** The members who have a calendar of their own: everybody on the domain. */
const MEMBERS = FAKE_DIRECTORY.people.filter(({ email }) => email.endsWith('@vednemesicnik.test'))

function personalCalendars(calendar: FakeCalendar) {
  let people = MEMBERS.map(({ email, name }) => {
    let isShared = !calendar.unshared.has(email)
    let times = (calendar.busyTimes.get(email) ?? []).map(
      ({ end, start }) =>
        `${start.toString({ smallestUnit: 'minute' })}–${end.toString({ smallestUnit: 'minute' })}`,
    )
    return html`<tr>
      <td>${name ?? ''} <code>${email}</code></td>
      <td>${times.length === 0 ? 'free' : times.join(', ')}</td>
      <td>
        <form method="post" action="${CONTROLS_PATH}/calendar/share">
          <input type="hidden" name="person" value="${email}" />
          <input type="hidden" name="shared" value="${isShared ? 'no' : 'yes'}" />
          ${isShared ? '' : html`<strong>not shared</strong>`}
          <button type="submit">${isShared ? 'Stop sharing' : 'Share again'}</button>
        </form>
      </td>
    </tr>`
  })
  return html`<h3>Free/busy</h3>
    <p>
      What each member has in their own calendar, on the Prague clock. The meeting's page shows it
      at the dates of whoever has not voted. <em>Does not answer (unavailable)</em> above silences
      these too.
    </p>
    <ul>
      ${choiceList(`${CONTROLS_PATH}/calendar/delay`, 'delay', BUSY_DELAYS, String(calendar.busyDelay))}
    </ul>
    <form method="post" action="${CONTROLS_PATH}/calendar/busy">
      <label
        >Who
        <select name="person">
          ${MEMBERS.map(({ email, name }) => html`<option value="${email}">${name ?? email}</option>`)}
        </select></label
      >
      <label>busy from <input type="datetime-local" name="from" required /></label>
      <label>to <input type="datetime-local" name="to" required /></label>
      <button type="submit">Add</button>
    </form>
    <table>
      <thead>
        <tr>
          <th>Member</th>
          <th>Busy</th>
          <th>Shared</th>
        </tr>
      </thead>
      <tbody>
        ${people}
      </tbody>
    </table>
    <form method="post" action="${CONTROLS_PATH}/calendar/clear">
      <button type="submit">Empty and share every personal calendar</button>
    </form>`
}

/** A `datetime-local` field as a wall-clock time, or `null`. */
function wallClock(value: string): Temporal.PlainDateTime | null {
  try {
    return Temporal.PlainDateTime.from(value)
  } catch {
    return null
  }
}

function changeEvent(calendar: FakeCalendar, id: string, change: string): void {
  if (change === RENAME) {
    let title = calendar.events.find(({ stored }) => stored.eventId === id)?.texts.title
    calendar.rewrite(id, { title: `${title} (renamed by hand)` })
  } else if (Object.hasOwn(EVENT_CHANGES, change)) {
    let by = EVENT_CHANGES[change]
    if (by == null) calendar.remove(id)
    else calendar.move(id, by)
  }
}

/** Does what a form of this section asks for; `false` for an address none of them has. */
export async function changeCalendar(
  pathname: string,
  request: Request,
  calendar: FakeCalendar,
): Promise<boolean> {
  let form = await request.formData()
  let field = (name: string) => String(form.get(name) ?? '')
  switch (pathname.slice(`${CONTROLS_PATH}/calendar`.length)) {
    case '': {
      let mode = CALENDAR_MODES.find((candidate) => candidate.key === field('mode'))
      if (mode !== undefined) calendar.setMode(mode.key)
      return true
    }
    case '/event':
      changeEvent(calendar, field('id'), field('change'))
      return true
    case '/busy': {
      let start = wallClock(field('from'))
      let end = wallClock(field('to'))
      if (start !== null && end !== null && Temporal.PlainDateTime.compare(start, end) < 0) {
        calendar.addBusy(field('person'), { end, start })
      }
      return true
    }
    case '/share':
      calendar.share(field('person'), field('shared') === 'yes')
      return true
    case '/clear':
      calendar.clearBusy()
      return true
    case '/delay': {
      let delay = BUSY_DELAYS.find((candidate) => candidate.key === field('delay'))
      if (delay !== undefined) calendar.setBusyDelay(Number(delay.key))
      return true
    }
    default:
      return false
  }
}
