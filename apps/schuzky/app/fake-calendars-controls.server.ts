import { html } from 'remix/html-template'

import type {
  FakeCalendars,
  FakeCalendarsMode,
  FakeSharedCalendar,
  FakeSharing,
} from './calendar/fake-calendars.server.ts'
import { choiceList } from '@vednemesicnik/server-kit/fake-controls.server.ts'
import { CONTROLS_PATH } from './fake-controls.server.ts'

/*
 * The calendars shared with the app's account on the fake app's controls: what the dialog of
 * _Kalendář spolku_ lists, and how the picked one stops working.
 */

/** The address this section's forms post under. */
export const SHARED_CALENDARS_PATH = `${CONTROLS_PATH}/shared-calendars`

const MODES: readonly { key: FakeCalendarsMode; label: string }[] = [
  { key: 'answers', label: 'Lists the calendars below' },
  { key: 'answers-late', label: 'Lists the same after 4 seconds' },
  { key: 'unavailable', label: 'Does not answer (unavailable)' },
]

const SHARINGS: readonly { key: FakeSharing; label: string }[] = [
  { key: 'write', label: 'Shared to make changes' },
  { key: 'read', label: 'Shared to see only' },
  { key: 'not-shared', label: 'Not shared, or not accepted' },
]

const BEFORE_PICK = [
  { key: 'confirms', label: 'Before the pick, dates are confirmed into the first one' },
  { key: 'needs-pick', label: 'Before the pick, no date can be confirmed, as in production' },
] as const

function changeButton(id: string, change: string, label: string, isNow = false) {
  return html`<form method="post" action="${SHARED_CALENDARS_PATH}/change">
    <input type="hidden" name="id" value="${id}" />
    <input type="hidden" name="change" value="${change}" />
    <button type="submit" ${isNow ? html`disabled` : ''}>${label}</button>
  </form>`
}

function calendarRow({ hasMeet, id, name, sharing }: FakeSharedCalendar) {
  return html`<tr>
    <td>${name}<br /><code>${id}</code></td>
    <td>${SHARINGS.map(({ key, label }) => changeButton(id, key, label, key === sharing))}</td>
    <td>
      ${hasMeet ? 'allowed' : html`<strong>not allowed</strong>`}
      ${changeButton(id, 'meet', hasMeet ? 'Forbid Meet' : 'Allow Meet')}
    </td>
    <td>${changeButton(id, 'rename', 'Rename')}</td>
  </tr>`
}

export function sharedCalendarsSection(calendars: FakeCalendars) {
  return html`<section>
    <h2>Calendars shared with the app's account</h2>
    <p>
      What <em>Kalendář spolku</em> in <em>Nastavení</em> offers, and what it says of the picked one
      when its sharing or Google Meet changes. Events are written into the picked one, and the fake
      calendar below refuses what its sharing or Meet does not allow.
    </p>
    <ul>
      ${choiceList(SHARED_CALENDARS_PATH, 'mode', MODES, calendars.mode)}
    </ul>
    <ul>
      ${choiceList(
        `${SHARED_CALENDARS_PATH}/before-pick`,
        'state',
        BEFORE_PICK,
        calendars.needsPick ? 'needs-pick' : 'confirms',
      )}
    </ul>
    <table>
      <thead>
        <tr>
          <th>Calendar</th>
          <th>Sharing</th>
          <th>Google Meet</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        ${calendars.all.map(calendarRow)}
      </tbody>
    </table>
    <form method="post" action="${SHARED_CALENDARS_PATH}/none">
      <button type="submit">Share none</button>
    </form>
  </section>`
}

function changeOne(calendars: FakeCalendars, id: string, change: string): void {
  let calendar = calendars.all.find((candidate) => candidate.id === id)
  if (calendar === undefined) return
  if (change === 'meet') calendars.change(id, { hasMeet: !calendar.hasMeet })
  if (change === 'rename') calendars.change(id, { name: `${calendar.name} (přejmenovaný)` })
  let sharing = SHARINGS.find(({ key }) => key === change)?.key
  if (sharing !== undefined) calendars.change(id, { sharing })
}

/** Does what a form of this section asks for; `false` for an address none of them has. */
export async function changeSharedCalendars(
  pathname: string,
  request: Request,
  calendars: FakeCalendars,
): Promise<boolean> {
  let form = await request.formData()
  let field = (name: string) => String(form.get(name) ?? '')
  switch (pathname.slice(SHARED_CALENDARS_PATH.length)) {
    case '': {
      let mode = MODES.find(({ key }) => key === field('mode'))
      if (mode !== undefined) calendars.setMode(mode.key)
      return true
    }
    case '/before-pick':
      calendars.setNeedsPick(field('state') === 'needs-pick')
      return true
    case '/change':
      changeOne(calendars, field('id'), field('change'))
      return true
    case '/none':
      calendars.unshareAll()
      return true
    default:
      return false
  }
}
