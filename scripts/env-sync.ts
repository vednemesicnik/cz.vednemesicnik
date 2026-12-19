import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'

/*
 * Brings every `.env` up to date with the `.env.example` beside it, so a variable a PR adds or a
 * comment it rewrites reaches the local file without copying it by hand. The example gives the
 * order and every comment; `.env` gives every value it has, byte for byte. A variable the
 * example names and `.env` lacks comes in with the example's value, usually empty. A variable
 * `.env` holds and the example does not stays, moved under a note at the end, since it may be a
 * secret nobody wants lost. A `.env` that does not exist yet is created from its example.
 *
 * It prints names and never values. Before it changes a `.env`, it copies it to `.env.backup`
 * beside it, replacing the backup of the run before; the root's `.gitignore` ignores every
 * `.env.*` but `.env.example`, so neither the backup nor the temporary file the new content is
 * renamed over `.env` from can be committed. Both keep the file's mode.
 *
 * Usage: `pnpm env:sync [--check] [folder…]` from the root. With no folder, every tracked
 * `.env.example` of the repository. `--check` writes nothing, says what would change and exits
 * with 1 when something would.
 */

/** A line or lines of a dotenv file: a variable's whole assignment, or anything else as it is. */
export type EnvPart =
  | { kind: 'text'; raw: string }
  | { kind: 'variable'; name: string; raw: string }

/** What syncing one `.env` with its example gives. */
export type EnvSync = {
  /** The variables the example names and `.env` did not have. */
  added: string[]
  /** The variables `.env` holds and the example does not, kept at the end. */
  extra: string[]
  text: string
}

/** The note the variables the example does not name stand under. */
export const EXTRA_NOTE =
  '# Not in .env.example: kept by `pnpm env:sync` so that no value is lost. Delete what is no longer used.'

const ASSIGNMENT = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/

/**
 * Where a quoted value that opens on the first line closes, as the index of the line that
 * holds its closing quote; the first line itself when the value is not quoted or closes there.
 *
 * @param lines The file's lines from the assignment on.
 * @param value What follows the `=` on the assignment's line.
 * @returns The index into `lines` of the assignment's last line.
 */
function lastLineOf(lines: string[], value: string): number {
  const opening = value.trimStart()[0]
  if (opening !== '"' && opening !== "'" && opening !== '`') return 0
  const afterOpening = value.slice(value.indexOf(opening) + 1)
  if (closes(afterOpening, opening)) return 0
  for (let index = 1; index < lines.length; index++) {
    if (closes(lines[index], opening)) return index
  }
  return 0
}

/**
 * Whether a piece of a quoted value holds its closing quote; inside double quotes a quote after
 * a backslash does not close it.
 *
 * @param text The piece of the value.
 * @param quote The quote it opened with.
 * @returns True when the quote closes in `text`.
 */
function closes(text: string, quote: string): boolean {
  for (let index = 0; index < text.length; index++) {
    if (quote === '"' && text[index] === '\\') {
      index++
    } else if (text[index] === quote) {
      return true
    }
  }
  return false
}

/**
 * Splits a dotenv file into its parts, an assignment with every line of its value together.
 * A commented-out assignment is text.
 *
 * @param text The file's content.
 * @returns The parts in the file's order; joined with a line break they give `text` back.
 */
export function parseEnv(text: string): EnvPart[] {
  const lines = text.split('\n')
  if (lines.at(-1) === '') lines.pop()
  const parts: EnvPart[] = []
  for (let index = 0; index < lines.length; index++) {
    const match = ASSIGNMENT.exec(lines[index])
    if (match === null) {
      parts.push({ kind: 'text', raw: lines[index] })
      continue
    }
    const last = index + lastLineOf(lines.slice(index), match[2])
    parts.push({
      kind: 'variable',
      name: match[1],
      raw: lines.slice(index, last + 1).join('\n'),
    })
    index = last
  }
  return parts
}

/**
 * The names a file assigns more than once, each named once.
 *
 * @param parts The file's parts.
 * @returns The repeated names, in the order they first repeat.
 */
export function repeatedNames(parts: EnvPart[]): string[] {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const part of parts) {
    if (part.kind !== 'variable') continue
    if (seen.has(part.name)) repeated.add(part.name)
    seen.add(part.name)
  }
  return [...repeated]
}

/**
 * Rebuilds `.env` on its example: the example's comments and order, `.env`'s values, the
 * example's value for a variable `.env` lacks, and `.env`'s other variables at the end under
 * {@link EXTRA_NOTE}. A note left there by an earlier run is not kept twice.
 *
 * @param example The content of `.env.example`.
 * @param env The content of `.env`, or `null` when it does not exist.
 * @returns The new content and which names were added or kept apart.
 */
export function syncEnv(example: string, env: string | null): EnvSync {
  const envParts = env === null ? [] : parseEnv(env)
  const values = new Map<string, string>()
  for (const part of envParts) {
    if (part.kind === 'variable') values.set(part.name, part.raw)
  }

  const named = new Set<string>()
  const added: string[] = []
  const lines: string[] = []
  for (const part of parseEnv(example)) {
    if (part.kind === 'text') {
      lines.push(part.raw)
      continue
    }
    named.add(part.name)
    const value = values.get(part.name)
    if (value === undefined && env !== null) added.push(part.name)
    lines.push(value ?? part.raw)
  }

  const extra = [...values.keys()].filter((name) => !named.has(name))
  if (extra.length > 0) {
    while (lines.at(-1)?.trim() === '') lines.pop()
    lines.push('', EXTRA_NOTE)
    for (const name of extra) lines.push(values.get(name) as string)
  }

  return { added, extra, text: `${lines.join('\n')}\n` }
}

/**
 * The tracked `.env.example` files, limited to the folders given when there are any.
 *
 * @param root The repository's root.
 * @param folders Folders relative to the root, or none for all.
 * @returns Paths relative to the root.
 */
function examples(root: string, folders: string[]): string[] {
  const output = execFileSync(
    'git',
    ['ls-files', '--', '.env.example', '**/.env.example'],
    { cwd: root, encoding: 'utf8' },
  )
  const all = output.split('\n').filter((line) => line !== '')
  if (folders.length === 0) return all
  const prefixes = folders.map((folder) => `${folder.replace(/\/+$/, '')}/`)
  return all.filter((path) =>
    prefixes.some((prefix) => `${dirname(path)}/`.startsWith(prefix)),
  )
}

function main(): void {
  const parameters = process.argv.slice(2)
  const isCheck = parameters.includes('--check')
  const folders = parameters.filter((parameter) => parameter !== '--check')
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], {
    encoding: 'utf8',
  }).trim()

  const found = examples(root, folders)
  if (found.length === 0) {
    console.error('No .env.example found.')
    process.exit(1)
  }

  let isAnyChange = false
  let isAnyRefused = false
  for (const examplePath of found) {
    const envPath = join(dirname(examplePath), '.env')
    const absolute = join(root, envPath)
    const env = existsSync(absolute) ? readFileSync(absolute, 'utf8') : null
    const repeated = env === null ? [] : repeatedNames(parseEnv(env))
    if (repeated.length > 0) {
      console.log(
        `${envPath}: left alone, it assigns ${repeated.join(', ')} more than once`,
      )
      isAnyRefused = true
      continue
    }

    const result = syncEnv(readFileSync(join(root, examplePath), 'utf8'), env)
    if (result.text === env) {
      console.log(`${envPath}: up to date`)
      continue
    }
    isAnyChange = true
    const notes = [
      env === null ? 'created' : 'comments and order from the example',
    ]
    if (result.added.length > 0) notes.push(`added ${result.added.join(', ')}`)
    if (result.extra.length > 0)
      notes.push(`kept at the end ${result.extra.join(', ')}`)
    if (env !== null && !isCheck) notes.push('the old one in .env.backup')
    console.log(
      `${envPath}: ${isCheck ? 'would change' : 'updated'} (${notes.join('; ')})`,
    )
    if (isCheck) continue

    const mode = env === null ? 0o600 : statSync(absolute).mode & 0o777
    if (env !== null) {
      const backup = `${absolute}.backup`
      copyFileSync(absolute, backup)
      chmodSync(backup, mode)
    }
    const temporary = `${absolute}.${process.pid}.tmp`
    writeFileSync(temporary, result.text, { mode })
    renameSync(temporary, absolute)
  }

  if (isAnyRefused || (isCheck && isAnyChange)) process.exit(1)
}

if (import.meta.main) main()
