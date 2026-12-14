import { FAKE_CALENDAR_ID } from './fake-calendar.server.ts'
import type { ListCalendars, SharedCalendar } from './shared-calendars.server.ts'

/** How a calendar is shared with the app's account, switched on `/_fake`. */
export type FakeSharing = 'not-shared' | 'read' | 'write'

/** Whether the fake list answers, switched on `/_fake`. */
export type FakeCalendarsMode = 'answers' | 'answers-late' | 'unavailable'

/** How long `answers-late` takes, so that the waits in Settings can be seen. */
const LATE_MS = 4_000

export type FakeSharedCalendar = Omit<SharedCalendar, 'canWrite'> & { sharing: FakeSharing }

/*
 * The calendars somebody could share. Only the first is shared at the start, as on the association's
 * own domain; the last has its name, and so is told apart by its id alone.
 */
const CALENDARS: readonly FakeSharedCalendar[] = [
  {
    description: 'Schůzky výboru, redakce a celého spolku',
    hasMeet: true,
    id: FAKE_CALENDAR_ID,
    name: 'Schůzky spolku',
    sharing: 'write',
  },
  {
    description: null,
    hasMeet: false,
    id: 'akce-spolku@group.calendar.vednemesicnik.test',
    name: 'Akce spolku',
    sharing: 'not-shared',
  },
  {
    description: null,
    hasMeet: true,
    id: 'zkusebni@group.calendar.vednemesicnik.test',
    name: 'Zkušební kalendář',
    sharing: 'not-shared',
  },
  {
    description: null,
    hasMeet: true,
    id: 'c_0a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f9@group.calendar.vednemesicnik.test',
    name: 'Schůzky spolku',
    sharing: 'not-shared',
  },
]

/** The calendars shared with the app's account, for the suite and the fake app. */
export function createFakeCalendars() {
  let calendars = new Map(CALENDARS.map((calendar) => [calendar.id, calendar]))
  let mode: FakeCalendarsMode = 'answers'
  let meanwhile: () => Promise<void> = async () => {}

  let list: ListCalendars = async () => {
    await meanwhile()
    if (mode === 'answers-late') await new Promise((resolve) => setTimeout(resolve, LATE_MS))
    if (mode === 'unavailable') return { status: 'unavailable' }
    return {
      calendars: [...calendars.values()]
        .filter(({ sharing }) => sharing !== 'not-shared')
        .map(({ sharing, ...calendar }) => ({ ...calendar, canWrite: sharing === 'write' })),
      status: 'ok',
    }
  }

  return {
    /** Every calendar, also one not shared. */
    get all(): readonly FakeSharedCalendar[] {
      return [...calendars.values()]
    },
    /** What happens while Google is asked, for the suite. */
    beforeAnswer(next: () => Promise<void>) {
      meanwhile = next
    },
    /** Changes a calendar as its owner would in Google Calendar. */
    change(id: string, change: Partial<Pick<FakeSharedCalendar, 'hasMeet' | 'name' | 'sharing'>>) {
      let known = calendars.get(id)
      if (known !== undefined) calendars.set(id, { ...known, ...change })
    },
    list,
    get mode() {
      return mode
    },
    setMode(next: FakeCalendarsMode) {
      mode = next
    },
    /** Takes the sharing of every calendar back. */
    unshareAll() {
      for (let [id, calendar] of calendars)
        calendars.set(id, { ...calendar, sharing: 'not-shared' })
    },
  }
}

export type FakeCalendars = ReturnType<typeof createFakeCalendars>
