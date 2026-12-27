import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import type { Database } from 'remix/data-table'

import { createBoardStore } from './data/boards.server.ts'
import { createPeopleStore } from './data/people.server.ts'
import { solvers, tasks } from './data/schema.generated.ts'
import { recordTaskEvent } from './data/task-events.server.ts'
import { createTaskStore } from './data/tasks.server.ts'
import type { TaskEventContent } from './domain/task-event.ts'
import { now, pragueDay, stamp } from './domain/time.ts'
import { FAKE_ACCOUNTS } from './fake-people.ts'

/*
 * Tasks in every state, for the fake app and the suite. They are written into the database, since
 * no form of the app moves a task between states yet (#1848).
 */

/** Somebody who solves tasks and never signs in to the fake app. */
const ELISKA = { email: 'eliska.prochazkova@vednemesicnik.test', name: 'Eliška Procházková' }

const PEOPLE = {
  eliska: ELISKA,
  jana: FAKE_ACCOUNTS.member,
  marie: FAKE_ACCOUNTS.administrator,
  tomas: FAKE_ACCOUNTS.editor,
}

type Name = keyof typeof PEOPLE

/** How long ago something happened, in days; `0.1` is a little over two hours. */
type DaysAgo = number

/** A task as it stands, with the steps that led there; the row and its history are both given. */
export type SeededTask = {
  addedBy: Name
  addedDaysAgo: DaysAgo
  cancelled?: { daysAgo: DaysAgo; reason: string | null }
  description?: string
  done?: { daysAgo: DaysAgo; result: string | null }
  /** Days from today; a negative one has passed. */
  dueInDays?: number
  /** The steps after the task was added, the oldest first; a person in one by their name here. */
  history?: { by: Name; content: TaskEventContent; daysAgo: DaysAgo; lostBy?: Name[] }[]
  isReady?: boolean
  links?: { label: string | null; url: string }[]
  readyDaysAgo?: DaysAgo
  solvers?: { daysAgo: DaysAgo; who: Name }[]
  startedDaysAgo?: DaysAgo
  title: string
}

/** An event that keeps nothing beside its kind. */
function plain(kind: Extract<TaskEventContent, { detail: null }>['kind']): TaskEventContent {
  return { detail: null, kind }
}

const RESULT = `Zaplaceno na rok, 2 904 Kč. Faktura je ve složce Účetnictví 2026.`
const REASON = 'Výlet se nekoná, termín se na schůzi nenašel. Domluva ve vlákně na Slacku.'

/**
 * The first five are one for each state and note the task's page draws (`13a`–`13d`), and the rest
 * what a board draws beside them (`11a`, `11b`), one long finished among them, which it leaves out.
 */
export const SPOLEK_TASKS: readonly SeededTask[] = [
  {
    addedBy: 'eliska',
    addedDaysAgo: 28,
    description:
      'Grant od města na Studentský časopis. Zprávu je potřeba odevzdat přes portál města; podklady (faktury, počty výtisků, fotky ze stánku) jsou ve sdílené složce.\nPostup: https://granty.external.test/navod-zprava',
    dueInDays: 30,
    history: [
      { by: 'marie', content: plain('readied'), daysAgo: 11 },
      { by: 'tomas', content: plain('taken'), daysAgo: 7 },
    ],
    links: [
      { label: 'Vlákno na Slacku', url: 'https://slack.external.test/archives/C042/p1733' },
      { label: 'Složka s podklady', url: 'https://drive.external.test/slozka' },
      { label: null, url: 'https://granty.external.test/vyzva-2026' },
    ],
    readyDaysAgo: 11,
    solvers: [{ daysAgo: 7, who: 'tomas' }],
    title: 'Napsat závěrečnou zprávu pro grant',
  },
  {
    addedBy: 'marie',
    addedDaysAgo: 13,
    description: 'Jarní číslo, 500 výtisků, 32 stran. Obvolat aspoň tři tiskárny.',
    dueInDays: -3,
    history: [
      { by: 'jana', content: plain('taken'), daysAgo: 6 },
      { by: 'eliska', content: plain('taken'), daysAgo: 5 },
      { by: 'jana', content: plain('started'), daysAgo: 0 },
    ],
    isReady: true,
    links: [{ label: 'Tabulka s cenami', url: 'https://docs.external.test/ceny' }],
    readyDaysAgo: 13,
    solvers: [
      { daysAgo: 6, who: 'jana' },
      { daysAgo: 5, who: 'eliska' },
    ],
    startedDaysAgo: 0,
    title: 'Zjistit cenu za tisk 500 výtisků',
  },
  {
    addedBy: 'marie',
    addedDaysAgo: 29,
    description: 'Zaplatit převodem z účtu spolku, fakturu dát do účetnictví.',
    done: { daysAgo: 3, result: RESULT },
    dueInDays: -1,
    history: [
      { by: 'jana', content: plain('taken'), daysAgo: 10 },
      { by: 'jana', content: plain('started'), daysAgo: 4 },
      { by: 'jana', content: { detail: { result: RESULT }, kind: 'done' }, daysAgo: 3 },
    ],
    readyDaysAgo: 10,
    solvers: [{ daysAgo: 10, who: 'jana' }],
    startedDaysAgo: 4,
    title: 'Zaplatit hosting na rok',
  },
  {
    addedBy: 'tomas',
    addedDaysAgo: 21,
    cancelled: { daysAgo: 1, reason: REASON },
    history: [
      { by: 'tomas', content: plain('taken'), daysAgo: 19 },
      {
        by: 'marie',
        content: { detail: { reason: REASON, solverIds: [] }, kind: 'cancelled' },
        daysAgo: 1,
        lostBy: ['tomas'],
      },
    ],
    isReady: true,
    readyDaysAgo: 21,
    title: 'Zajistit autobus na výlet redakce',
  },
  {
    addedBy: 'jana',
    addedDaysAgo: 40,
    history: [
      { by: 'eliska', content: plain('taken'), daysAgo: 38 },
      { by: 'eliska', content: plain('started'), daysAgo: 37 },
      { by: 'eliska', content: plain('stopped'), daysAgo: 30 },
      {
        by: 'jana',
        content: { detail: { solverIds: [] }, kind: 'removed' },
        daysAgo: 25,
        lostBy: ['tomas'],
      },
      {
        by: 'marie',
        content: { detail: { solverIds: [] }, kind: 'backlogged' },
        daysAgo: 20,
        lostBy: ['eliska', 'jana'],
      },
    ],
    title: 'Přeskládat krabice ve skladu',
  },
  {
    addedBy: 'eliska',
    addedDaysAgo: 24,
    dueInDays: -2,
    isReady: true,
    readyDaysAgo: 24,
    title:
      'Připravit stánek na Den otevřených dveří fakulty: banner, letáky, čísla k rozdání a rozpis služeb na celý den od 9 do 17',
  },
  {
    addedBy: 'tomas',
    addedDaysAgo: 18,
    dueInDays: 9,
    isReady: true,
    readyDaysAgo: 9,
    solvers: [
      { daysAgo: 9, who: 'eliska' },
      { daysAgo: 8, who: 'tomas' },
      { daysAgo: 7, who: 'marie' },
      { daysAgo: 6, who: 'jana' },
    ],
    startedDaysAgo: 5,
    title: 'Přestěhovat archiv čísel do nové klubovny',
  },
  {
    addedBy: 'jana',
    addedDaysAgo: 80,
    done: { daysAgo: 40, result: null },
    readyDaysAgo: 78,
    solvers: [{ daysAgo: 78, who: 'eliska' }],
    startedDaysAgo: 60,
    title: 'Vyúčtovat podzimní číslo',
  },
  {
    addedBy: 'marie',
    addedDaysAgo: 12,
    done: { daysAgo: 8, result: null },
    readyDaysAgo: 12,
    solvers: [{ daysAgo: 11, who: 'marie' }],
    startedDaysAgo: 10,
    title: 'Objednat obálky na rozesílku',
  },
  { addedBy: 'marie', addedDaysAgo: 6, isReady: true, readyDaysAgo: 6, title: 'Sehnat korektora' },
  { addedBy: 'tomas', addedDaysAgo: 4, dueInDays: 400, title: 'Objednat samolepky na veletrh' },
]

/** A date `days` ago; `0` is a minute ago. */
function daysAgo(days: DaysAgo): Temporal.Instant {
  return now().subtract({ minutes: Math.round(days * 24 * 60) + 1 })
}

function stampAgo(days: DaysAgo | undefined): string | null {
  return days === undefined ? null : stamp(daysAgo(days))
}

/** The ID of each of `PEOPLE`, each with a row as after a sign-in. */
async function idsOf(database: Database): Promise<Record<Name, string>> {
  let store = createPeopleStore(database)
  let ids = {} as Record<Name, string>
  for (let [name, { email, name: displayName }] of Object.entries(PEOPLE)) {
    await store.recordSignIn(email, displayName, now())
    ids[name as Name] = (await store.find(email))!.id
  }
  return ids
}

/** Writes the tasks to the board with this key, in their order. Answers with their numbers. */
export async function seedTasks(
  database: Database,
  key: string,
  seeded: readonly SeededTask[],
): Promise<number[]> {
  let board = await createBoardStore(database).findByKey(key)
  if (board === null) throw new Error(`The seed's board ${key} is not there.`)
  let store = createTaskStore(database)
  let ids = await idsOf(database)
  let numbers: number[] = []

  for (let task of seeded) {
    let added = await store.add(
      ids[task.addedBy],
      board.id,
      {
        description: task.description ?? null,
        dueOn:
          task.dueInDays === undefined
            ? null
            : pragueDay(now()).add({ days: task.dueInDays }).toString(),
        formKey: newKey(),
        isReady: task.isReady === true,
        links: task.links ?? [],
        title: task.title,
      },
      daysAgo(task.addedDaysAgo),
    )
    if (!added.ok) throw new Error(`The seed's board ${key} is closed.`)
    numbers.push(added.number)
    let row = (await store.find(board.id, added.number))!
    let isOrdered = task.startedDaysAgo === undefined && task.cancelled === undefined
    await database.update(tasks, row.id, {
      ...(isOrdered ? {} : { position: null }),
      cancel_reason: task.cancelled?.reason ?? null,
      cancelled_at: stampAgo(task.cancelled?.daysAgo),
      done_at: stampAgo(task.done?.daysAgo),
      done_note: task.done?.result ?? null,
      ready_at: stampAgo(task.readyDaysAgo),
      started_at: stampAgo(task.startedDaysAgo),
    })
    for (let solver of task.solvers ?? []) {
      await database.create(solvers, {
        person_id: ids[solver.who],
        taken_at: stamp(daysAgo(solver.daysAgo)),
        task_id: row.id,
      })
    }
    for (let { by, content, daysAgo: days, lostBy = [] } of task.history ?? []) {
      let solverIds = lostBy.map((name) => ids[name])
      let filled =
        content.detail !== null && 'solverIds' in content.detail
          ? ({ ...content, detail: { ...content.detail, solverIds } } as TaskEventContent)
          : content
      await recordTaskEvent(database, row.id, ids[by], filled, daysAgo(days))
    }
  }
  return numbers
}
