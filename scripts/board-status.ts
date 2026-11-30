import { execFileSync } from 'node:child_process'

/*
 * Moves an issue's Status forward on every project board it is on, as `/plan-issue` (`Todo`)
 * and `/implement-issue` (`In Progress`) need it: the board's own workflows move it only when
 * an item is added, a PR links and the issue closes, so without this an issue being worked on
 * stays in `Todo` until its PR opens. A board's Status is its own field, apart from the issue's
 * status, and Projects cannot group by the latter.
 *
 * It never moves an item back, as a skill never moves an issue's status back, and a board
 * without a column of that name is left alone.
 *
 * Usage: `node scripts/board-status.ts <issue-number> <status>`, from the repository, with a
 * `gh` token that has the `project` scope.
 */

/** One option of a board's single-select Status field. */
export type StatusOption = { id: string; name: string }

/**
 * The option an item moves to, or `null` when it stays: the board has no `target` column, or
 * the item already stands at it or further along the field's order. An item with no Status
 * moves.
 */
export function boardMove(
  options: readonly StatusOption[],
  current: string | null,
  target: string,
): StatusOption | null {
  const targetIndex = options.findIndex((option) => option.name === target)
  if (targetIndex === -1) return null
  const currentIndex =
    current === null
      ? -1
      : options.findIndex((option) => option.name === current)
  return currentIndex >= targetIndex ? null : options[targetIndex]
}

type ProjectItem = {
  fieldValueByName: { name?: string } | null
  id: string
  project: {
    field: { id?: string; options?: StatusOption[] } | null
    id: string
    title: string
  }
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
    console.error('Usage: node scripts/board-status.ts <issue-number> <status>')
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
    const { field, title } = item.project
    const current = item.fieldValueByName?.name ?? null
    const move =
      field?.id === undefined
        ? null
        : boardMove(field.options ?? [], current, target)
    if (field?.id === undefined || move === null) {
      console.log(`${title}: ${current ?? 'no Status'}, left as it is`)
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
      field.id,
      '--single-select-option-id',
      move.id,
    ])
    console.log(`${title}: ${current ?? 'no Status'} → ${move.name}`)
  }
}

if (import.meta.main) main()
