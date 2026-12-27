import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import type { Database } from 'remix/data-table'

import { createBoardStore } from './data/boards.server.ts'
import { createPeopleStore } from './data/people.server.ts'
import type { MoveRequest } from './data/task-moves.server.ts'
import { createTaskStore } from './data/tasks.server.ts'
import { now, pragueDay } from './domain/time.ts'
import { FAKE_ACCOUNTS } from './fake-people.ts'

/*
 * Tasks in every state, for the fake app and the suite, each moved there through the store at the
 * time it says.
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

/** What was done with a task: a move, with what it carries beside the version. */
type SeededMove =
  | Exclude<MoveRequest['move'], 'cancel' | 'finish' | 'remove-solvers'>
  | { move: 'cancel'; reason: string | null }
  | { move: 'finish'; result: string | null }
  | { move: 'remove-solvers'; who: Name[] }

/** A task with the steps that led where it stands, the oldest first. */
export type SeededTask = {
  addedBy: Name
  addedDaysAgo: DaysAgo
  /** An administrator deleted it after its steps, and the line the store left has this `reason`. */
  deleted?: { by: Name; daysAgo: DaysAgo; reason: string }
  description?: string
  /** Days from today; a negative one has passed. */
  dueInDays?: number
  isReady?: boolean
  links?: { label: string | null; url: string }[]
  steps?: { by: Name; daysAgo: DaysAgo; move: SeededMove }[]
  title: string
}

/** The steps of somebody who took a task on, started it and, when said so, finished it. */
export function workOf(
  by: Name,
  days: { done?: DaysAgo; started: DaysAgo; taken: DaysAgo },
): NonNullable<SeededTask['steps']> {
  let steps: NonNullable<SeededTask['steps']> = [
    { by, daysAgo: days.taken, move: 'take' },
    { by, daysAgo: days.started, move: 'start' },
  ]
  if (days.done !== undefined) {
    steps.push({ by, daysAgo: days.done, move: { move: 'finish', result: null } })
  }
  return steps
}

const RESULT = `Zaplaceno na rok, 2 904 Kč. Faktura je ve složce Účetnictví 2026.`
const PRINT_RESULT =
  '500 výtisků za 21 400 Kč, tiskárna je dovezla o dva dny dřív.\nNabídky ostatních tří tiskáren jsou v tabulce v odkazech.'
const DELETION_REASON =
  'V popisu byla telefonní čísla dárců, která na nástěnku nepatří.\n\nJana je má u sebe, na dopisy se jí ptejte přímo.'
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
    links: [
      { label: 'Vlákno na Slacku', url: 'https://slack.external.test/archives/C042/p1733' },
      { label: 'Složka s podklady', url: 'https://drive.external.test/slozka' },
      { label: null, url: 'https://granty.external.test/vyzva-2026' },
    ],
    steps: [
      { by: 'marie', daysAgo: 11, move: 'ready' },
      { by: 'tomas', daysAgo: 7, move: 'take' },
    ],
    title: 'Napsat závěrečnou zprávu pro grant',
  },
  {
    addedBy: 'marie',
    addedDaysAgo: 13,
    description: 'Jarní číslo, 500 výtisků, 32 stran. Obvolat aspoň tři tiskárny.',
    dueInDays: -3,
    isReady: true,
    links: [{ label: 'Tabulka s cenami', url: 'https://docs.external.test/ceny' }],
    steps: [
      { by: 'jana', daysAgo: 6, move: 'take' },
      { by: 'eliska', daysAgo: 5, move: 'take' },
      { by: 'jana', daysAgo: 0, move: 'start' },
    ],
    title: 'Zjistit cenu za tisk 500 výtisků',
  },
  {
    addedBy: 'marie',
    addedDaysAgo: 29,
    description: 'Zaplatit převodem z účtu spolku, fakturu dát do účetnictví.',
    dueInDays: -1,
    steps: [
      { by: 'jana', daysAgo: 10, move: 'take' },
      { by: 'jana', daysAgo: 4, move: 'start' },
      { by: 'jana', daysAgo: 3, move: { move: 'finish', result: RESULT } },
    ],
    title: 'Zaplatit hosting na rok',
  },
  {
    addedBy: 'tomas',
    addedDaysAgo: 21,
    isReady: true,
    steps: [
      { by: 'tomas', daysAgo: 19, move: 'take' },
      { by: 'marie', daysAgo: 1, move: { move: 'cancel', reason: REASON } },
    ],
    title: 'Zajistit autobus na výlet redakce',
  },
  {
    addedBy: 'jana',
    addedDaysAgo: 40,
    steps: [
      { by: 'eliska', daysAgo: 38, move: 'take' },
      { by: 'eliska', daysAgo: 37, move: 'start' },
      { by: 'tomas', daysAgo: 36, move: 'take' },
      { by: 'jana', daysAgo: 35, move: 'take' },
      { by: 'eliska', daysAgo: 30, move: 'stop' },
      { by: 'jana', daysAgo: 25, move: { move: 'remove-solvers', who: ['tomas'] } },
      { by: 'marie', daysAgo: 20, move: 'backlog' },
    ],
    title: 'Přeskládat krabice ve skladu',
  },
  {
    addedBy: 'eliska',
    addedDaysAgo: 24,
    dueInDays: -2,
    isReady: true,
    title:
      'Připravit stánek na Den otevřených dveří fakulty: banner, letáky, čísla k rozdání a rozpis služeb na celý den od 9 do 17',
  },
  {
    addedBy: 'tomas',
    addedDaysAgo: 18,
    dueInDays: 9,
    isReady: true,
    steps: [
      { by: 'eliska', daysAgo: 9, move: 'take' },
      { by: 'tomas', daysAgo: 8, move: 'take' },
      { by: 'marie', daysAgo: 7, move: 'take' },
      { by: 'jana', daysAgo: 6, move: 'take' },
      { by: 'eliska', daysAgo: 5, move: 'start' },
    ],
    title: 'Přestěhovat archiv čísel do nové klubovny',
  },
  {
    addedBy: 'jana',
    addedDaysAgo: 80,
    steps: workOf('eliska', { done: 40, started: 60, taken: 78 }),
    title: 'Vyúčtovat podzimní číslo',
  },
  {
    addedBy: 'marie',
    addedDaysAgo: 12,
    steps: workOf('marie', { done: 8, started: 10, taken: 11 }),
    title: 'Objednat obálky na rozesílku',
  },
  { addedBy: 'marie', addedDaysAgo: 6, isReady: true, title: 'Sehnat korektora' },
  { addedBy: 'tomas', addedDaysAgo: 4, dueInDays: 400, title: 'Objednat samolepky na veletrh' },
]

/** What the backlog of the first board holds besides, so that it is longer than the window (`12a`). */
export const LONG_BACKLOG: readonly SeededTask[] = [
  'Doplnit plakátky na nástěnky fakult',
  'Domluvit prostory na jarní setkání',
  'Projít seznam odběratelů newsletteru',
  'Sepsat pravidla pro půjčování techniky',
  'Vyměnit baterie v diktafonech',
  'Najít nového dodavatele samolepek',
  'Připravit anketu mezi čtenáři',
  'Roztřídit fotky z letního výletu',
  'Obnovit předplatné fotobanky',
  'Zeptat se knihovny na výměnu čísel',
  'Napsat medailonky nových redaktorů',
  'Sehnat stojan na časopisy do menzy',
].map((title, index) => ({
  addedBy: index % 2 === 0 ? 'marie' : 'tomas',
  addedDaysAgo: 3,
  dueInDays: index % 3 === 0 ? 20 + index : undefined,
  title,
}))

/** What is over on the first board besides, so that its archive has a second page (`17a`). */
export const LONG_ARCHIVE: readonly SeededTask[] = [
  {
    addedBy: 'marie',
    addedDaysAgo: 90,
    steps: [
      { by: 'tomas', daysAgo: 88, move: 'take' },
      { by: 'eliska', daysAgo: 87, move: 'take' },
      { by: 'tomas', daysAgo: 80, move: 'start' },
      { by: 'tomas', daysAgo: 60, move: { move: 'finish', result: PRINT_RESULT } },
    ],
    title: 'Objednat tisk podzimního čísla',
  },
  {
    addedBy: 'marie',
    addedDaysAgo: 75,
    isReady: true,
    steps: [{ by: 'marie', daysAgo: 70, move: { move: 'cancel', reason: null } }],
    title: 'Zajistit fotografa na imatrikulace',
  },
  {
    addedBy: 'marie',
    addedDaysAgo: 68,
    deleted: { by: 'marie', daysAgo: 65, reason: 'Přidáno omylem dvakrát.' },
    title: 'Zajistit fotografa na imatrikulace',
  },
  {
    addedBy: 'jana',
    addedDaysAgo: 50,
    deleted: { by: 'marie', daysAgo: 45, reason: DELETION_REASON },
    title: 'Zavolat dárcům',
  },
  ...Array.from({ length: 20 }, (_, index): SeededTask => {
    let number = 20 - index
    let days = 100 + 30 * index
    return {
      addedBy: 'jana',
      addedDaysAgo: days + 20,
      steps: workOf(index % 2 === 0 ? 'jana' : 'eliska', {
        done: days,
        started: days + 5,
        taken: days + 10,
      }),
      title: `Rozeslat číslo ${number} předplatitelům`,
    }
  }),
]

/** A second board of the member's, whose tasks have no deadline: one started, one still to start. */
export const WEB_TASKS: readonly SeededTask[] = [
  {
    addedBy: 'marie',
    addedDaysAgo: 34,
    isReady: true,
    steps: [{ by: 'jana', daysAgo: 30, move: 'take' }],
    title: 'Domluvit focení na web s fotografkou',
  },
  {
    addedBy: 'marie',
    addedDaysAgo: 15,
    isReady: true,
    steps: workOf('jana', { started: 5, taken: 9 }),
    title: 'Projít korektury rozhovoru s děkankou',
  },
  { addedBy: 'jana', addedDaysAgo: 3, isReady: true, title: 'Popsat fotky z vernisáže' },
]

/** A date `days` ago; `0` is a minute ago. */
function daysAgo(days: DaysAgo): Temporal.Instant {
  return now().subtract({ minutes: Math.round(days * 24 * 60) + 1 })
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

/** A step as the store takes it. */
function requestOf(step: SeededMove, version: number, ids: Record<Name, string>): MoveRequest {
  if (step === 'take' || step === 'let-go') return { move: step }
  if (typeof step === 'string') return { move: step, version }
  if (step.move !== 'remove-solvers') return { ...step, version }
  return { move: step.move, solverIds: step.who.map((name) => ids[name]), version }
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
    let { id } = (await store.find(board.id, added.number))!
    for (let step of task.steps ?? []) {
      let { version } = (await store.find(board.id, added.number))!
      let moved = await store.move(
        ids[step.by],
        id,
        requestOf(step.move, version, ids),
        daysAgo(step.daysAgo),
      )
      if (!moved.ok) throw new Error(`The seed's step of ${task.title} was refused.`)
    }
    if (task.deleted !== undefined) {
      let { by, daysAgo: days, reason } = task.deleted
      let { version } = (await store.find(board.id, added.number))!
      let actor = { email: PEOPLE[by].email, id: ids[by] }
      let deleted = await store.delete(actor, { reason, taskId: id, version }, daysAgo(days))
      if (!deleted.ok) throw new Error(`The seed's deletion of ${task.title} was refused.`)
    }
  }
  return numbers
}
