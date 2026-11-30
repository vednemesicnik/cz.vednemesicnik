import { execFileSync } from 'node:child_process'

/*
 * Moves an issue's Status forward on every project board it is on, as `/plan-issue` (`Todo`)
 * and `/implement-issue` (`In Progress`) need it: the board's own workflows move it only when
 * an item is added, a PR links and the issue closes, so without this an issue being worked on
 * stays in `Todo` until its PR opens. A board's Status is its own field, apart from the issue's
 * status, and Projects cannot group by the latter (log 0098).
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

const QUERY = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    issue(number: $number) {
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

function main(): void {
  const [number, target] = process.argv.slice(2)
  if (number === undefined || !/^\d+$/.test(number) || target === undefined) {
    console.error('Usage: pnpm -s -w board:status <issue-number> <status>')
    process.exit(2)
  }
  const [owner, name] = gh([
    'repo',
    'view',
    '--json',
    'nameWithOwner',
    '-q',
    '.nameWithOwner',
  ]).split('/')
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
  const items: ProjectItem[] =
    answer.data.repository.issue?.projectItems.nodes ?? []
  if (items.length === 0) {
    console.log(`#${number} is on no board.`)
    return
  }
  for (const item of items) {
    const title = item.project.title
    const current = item.fieldValueByName?.name ?? 'no Status'
    const move = itemMove(item, target)
    if ('reason' in move) {
      console.log(`${title}: ${current}, left as it is (${move.reason})`)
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
    console.log(`${title}: ${current} → ${move.option.name}`)
  }
}

if (import.meta.main) main()
