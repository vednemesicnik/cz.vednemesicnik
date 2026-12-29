import { execFileSync } from 'node:child_process'

/*
 * Moves an issue's Status forward on every project board it is on, as `/plan-issue` (`Todo`)
 * and `/implement-issue` (`In Progress`) need it: the board's own workflows move it only when
 * an item is added, a PR links and the issue closes, so without this an issue being worked on
 * stays in `Todo` until its PR opens. A board's Status is its own field, apart from the issue's
 * status, and Projects cannot group by the latter (log 0098).
 *
 * `In Progress` takes every open issue above along, a split issue and the epic over it alike,
 * since they are under way once their first part is: the board, the issue's own status, and the
 * user of the `gh` token as the assignee where there is nobody yet. `Todo` stays with the issue
 * itself, because a planned part starts nothing above it.
 *
 * It never moves an item back, as a skill never moves an issue's status back. A board without
 * a Status field or without a column of that name is left alone, and the line says which, so a
 * renamed column shows up in the skill's report.
 *
 * Usage: `pnpm -s -w board:status <issue-number> <status>` from any folder of the repository,
 * with a `gh` token that has the `project` scope.
 */

/** One option of a board's single-select Status field. */
export type StatusOption = { id: string; name: string }

/** An issue's item on one board, as the query below returns it. */
export type ProjectItem = {
  fieldValueByName: { name?: string } | null
  id: string
  project: {
    /** `{}` when the board's `Status` is not a single-select field, `null` when it has none. */
    field: { id?: string; options?: StatusOption[] } | null
    id: string
    title: string
  }
}

/** What happens to one item: the option it moves to on that field, or why it stays. */
export type ItemMove =
  | { fieldId: string; option: StatusOption }
  | { reason: string }

/**
 * The move of `item` to the `target` column. An item with no Status moves; one that already
 * stands at the target or further along the field's order stays.
 */
export function itemMove(item: ProjectItem, target: string): ItemMove {
  const field = item.project.field
  if (field?.id === undefined || field.options === undefined) {
    return { reason: 'no Status field' }
  }
  const targetIndex = field.options.findIndex(
    (option) => option.name === target,
  )
  if (targetIndex === -1) return { reason: `no "${target}" column` }
  const current = item.fieldValueByName?.name
  const currentIndex =
    current === undefined
      ? -1
      : field.options.findIndex((option) => option.name === current)
  if (currentIndex >= targetIndex) return { reason: `already ${current}` }
  return { fieldId: field.id, option: field.options[targetIndex] }
}

/** The board column that takes the issues above along. */
const STARTED = 'In Progress'

/** An issue as the query below returns it. */
export type Issue = {
  assignees: { totalCount: number }
  parent: { number: number; repository: { nameWithOwner: string } } | null
  projectItems: { nodes: ProjectItem[] }
  state: 'CLOSED' | 'OPEN'
  status: { name: string } | null
}

/**
 * What an issue above still needs once a part of it is being worked on. A closed one needs
 * nothing, a status further along stays, and whoever leads it already is left alone.
 */
export function parentStart(
  issue: Pick<Issue, 'assignees' | 'state' | 'status'>,
): {
  needsAssignee: boolean
  needsStatus: boolean
} {
  const isOpen = issue.state === 'OPEN'
  const status = issue.status?.name ?? 'Backlog'
  return {
    needsAssignee: isOpen && issue.assignees.totalCount === 0,
    needsStatus: isOpen && (status === 'Backlog' || status === 'Todo'),
  }
}

const QUERY = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    issue(number: $number) {
      state
      status { name }
      assignees(first: 1) { totalCount }
      parent { number repository { nameWithOwner } }
      projectItems(first: 20) {
        nodes {
          id
          project {
            id
            title
            field(name: "Status") {
              ... on ProjectV2SingleSelectField { id options { id name } }
            }
          }
          fieldValueByName(name: "Status") {
            ... on ProjectV2ItemFieldSingleSelectValue { name }
          }
        }
      }
    }
  }
}`

/** Runs `gh`; a failure ends the script with what `gh` said, which names the cause. */
function gh(args: string[]): string {
  try {
    return execFileSync('gh', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr?.trim()
    console.error(stderr || String(error))
    process.exit(1)
  }
}

/** Reads one issue; `null` when the repository has none of that number. */
function readIssue(repository: string, number: string): Issue | null {
  const [owner, name] = repository.split('/')
  const answer = JSON.parse(
    gh([
      'api',
      'graphql',
      '-F',
      `owner=${owner}`,
      '-F',
      `name=${name}`,
      '-F',
      `number=${number}`,
      '-f',
      `query=${QUERY}`,
    ]),
  )
  return answer.data.repository.issue
}

/** Moves the issue on each of its boards and prints where it stands, each line after `label`. */
function moveOnBoards(issue: Issue, target: string, label: string): void {
  const items = issue.projectItems.nodes
  if (items.length === 0) {
    console.log(`${label}on no board`)
    return
  }
  for (const item of items) {
    const title = item.project.title
    const current = item.fieldValueByName?.name ?? 'no Status'
    const move = itemMove(item, target)
    if ('reason' in move) {
      console.log(
        `${label}${title}: ${current}, left as it is (${move.reason})`,
      )
      continue
    }
    gh([
      'project',
      'item-edit',
      '--id',
      item.id,
      '--project-id',
      item.project.id,
      '--field-id',
      move.fieldId,
      '--single-select-option-id',
      move.option.id,
    ])
    console.log(`${label}${title}: ${current} → ${move.option.name}`)
  }
}

/** Starts every open issue above `issue`, up to the topmost one. */
function startParents(issue: Issue): void {
  let parent = issue.parent
  while (parent !== null) {
    const number = String(parent.number)
    const repository = parent.repository.nameWithOwner
    const label = `Parent ${repository}#${number}: `
    const above = readIssue(repository, number)
    if (above === null) return
    if (above.state === 'OPEN') {
      moveOnBoards(above, STARTED, label)
      const { needsAssignee, needsStatus } = parentStart(above)
      if (needsStatus) {
        gh([
          'api',
          '-X',
          'PATCH',
          `repos/${repository}/issues/${number}`,
          '-f',
          'status=In progress',
        ])
        console.log(`${label}status → In progress`)
      }
      if (needsAssignee) {
        gh([
          'issue',
          'edit',
          number,
          '--repo',
          repository,
          '--add-assignee',
          '@me',
        ])
        console.log(`${label}assigned to you`)
      }
    }
    parent = above.parent
  }
}

function main(): void {
  const [number, target] = process.argv.slice(2)
  if (number === undefined || !/^\d+$/.test(number) || target === undefined) {
    console.error('Usage: pnpm -s -w board:status <issue-number> <status>')
    process.exit(2)
  }
  const repository = gh([
    'repo',
    'view',
    '--json',
    'nameWithOwner',
    '-q',
    '.nameWithOwner',
  ])
  const issue = readIssue(repository, number)
  if (issue === null) {
    console.error(`#${number} is no issue of ${repository}.`)
    process.exit(1)
  }
  moveOnBoards(issue, target, '')
  if (target === STARTED) startParents(issue)
}

if (import.meta.main) main()
