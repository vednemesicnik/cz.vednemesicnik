import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { parseEnv as parseWithNode } from 'node:util'

/*
 * Brings every `.env` up to date with the `.env.example` beside it, so a variable a PR adds or a
 * comment it rewrites reaches the local file without copying it by hand. The example gives the
 * order and every comment; `.env` gives every value it has, byte for byte. A variable the
 * example names and `.env` lacks comes in with the example's value, usually empty. Whatever else
 * `.env` holds that is no plain comment (a variable the example does not name, a commented-out
 * assignment, a line it cannot read) stays, moved under a note at the end, since it may be a
 * secret nobody wants lost. The file's plain comments give way to the example's, and the lines
 * of those that the example does not have are named. A `.env` that does not exist yet is created
 * from its example.
 *
 * It prints names and line numbers, never values: a name that does not look like one, which a
 * base64 key ending in `=` can pass for, is printed as its line. Before it changes a `.env`, it
 * copies it to `.env.backup`
 * beside it, replacing the backup of the run before. The root's `.gitignore` ignores every
 * `.env.*` but `.env.example` and `.dockerignore` every `.env.*`, so neither the backup nor the
 * temporary file the new content is renamed over `.env` from can be committed or reach an
 * image. Both keep the file's mode. A `.env` it cannot rebuild safely is left alone and named:
 * one that is a symbolic link, assigns a name twice, or has a value whose end is unclear: a
 * quoted one that never closes or that Node's `--env-file` and dotenv close on different lines,
 * or one of spaces alone, which Node reads as the next line. Moved, such a value would take in
 * the lines after it. Last, before it writes, it reads the old file and the new one with Node's
 * own parser and leaves the file alone if any value would read differently. How Docker Compose
 * reads `docker/local/.env` is not modelled.
 *
 * Usage: `pnpm env:sync [--check] [folder…]`, a folder relative to where it is typed. With no
 * folder, every tracked `.env.example` of the repository. `--check` writes nothing, says what
 * would change and exits with 1 when something would; a `.env` left alone or a folder without an
 * example also exits with 1.
 */

/**
 * A line or lines of a dotenv file, with the number of its first line: a variable's whole
 * assignment, a commented-out one with every `#` line of its value, or any other line as it is.
 */
export type EnvPart =
  | { kind: 'text'; line: number; raw: string }
  | { kind: 'commented'; line: number; name: string; raw: string }
  | {
      kind: 'variable'
      line: number
      name: string
      raw: string
      /**
       * True when a quoted value never closes, or ends on another line for Node's `--env-file`,
       * which closes it at the first quote, than for dotenv, which may skip one after a backslash,
       * and when the value is spaces alone, which Node reads as the line after it.
       */
      hasUnclearEnd: boolean
    }

/** What syncing one `.env` with its example gives. */
export type EnvSync = {
  /** The variables the example names and `.env` did not have. */
  added: string[]
  /** The numbers of `.env`'s plain comment lines that the example does not have, dropped. */
  dropped: number[]
  /**
   * What `.env` holds and the example does not, kept at the end, as {@link printable} gives it:
   * a variable by its name, a commented-out assignment as `# NAME`, any other line as `line N`.
   */
  extra: string[]
  text: string
}

/** The note that what `.env` holds and the example does not stands under. */
export const EXTRA_NOTE =
  '# Not in .env.example: kept by `pnpm env:sync` so that no value is lost. Delete what is no longer used.'

// The name is whatever stands before `=` without a space, as Node's `--env-file` reads it.
const ASSIGNMENT = /^\s*(?:export\s+)?([^\s=#][^\s=]*)\s*=(.*)$/

const COMMENTED_ASSIGNMENT = /^\s*#+\s*(?:export\s+)?([^\s=#][^\s=]*)\s*=(.*)$/

const COMMENT_MARK = /^\s*#+\s?/

const PRINTABLE_NAME = /^[A-Z_][A-Z0-9_]*$/

/**
 * How the output names an assignment: by its name when it is a name as the repository writes
 * them, otherwise by its line, since what stands before `=` may be a value.
 *
 * @param name What stands before `=`.
 * @param line The number of the assignment's first line.
 * @returns The name, or `line N`.
 */
export function printable(name: string, line: number): string {
  return PRINTABLE_NAME.test(name) ? name : `line ${line}`
}

/**
 * Where a quoted value that opens on the first line closes, as the index of the line that
 * holds its closing quote; the first line itself when the value is not quoted.
 *
 * @param lines The value's lines, the first of them from the assignment.
 * @param value What follows the `=` on the assignment's line.
 * @param isEscapeAware Whether a backslash can keep a double quote from closing, as in dotenv.
 * @returns The index into `lines` of the assignment's last line, or `null` when it never closes.
 */
function lastLineOf(
  lines: string[],
  value: string,
  isEscapeAware: boolean,
): number | null {
  const opening = value.trimStart()[0]
  if (opening !== '"' && opening !== "'" && opening !== '`') return 0
  const afterOpening = value.slice(value.indexOf(opening) + 1)
  if (closes(afterOpening, opening, isEscapeAware)) return 0
  for (let index = 1; index < lines.length; index++) {
    if (closes(lines[index], opening, isEscapeAware)) return index
  }
  return null
}

/**
 * Whether a piece of a quoted value holds its closing quote.
 *
 * @param text The piece of the value.
 * @param quote The quote it opened with.
 * @param isEscapeAware Whether a backslash can keep a quote from closing: as in dotenv, a quote
 *   after one closes only when nothing but a comment follows it on the line.
 * @returns True when the quote closes in `text`.
 */
function closes(text: string, quote: string, isEscapeAware: boolean): boolean {
  for (let index = 0; index < text.length; index++) {
    if (isEscapeAware && text[index] === '\\') {
      const after = text.slice(index + 2).trim()
      if (
        text[index + 1] === quote &&
        (after === '' || after.startsWith('#'))
      ) {
        return true
      }
      index++
    } else if (text[index] === quote) {
      return true
    }
  }
  return false
}

/**
 * Splits a dotenv file into its parts, an assignment with every line of its value together,
 * and a commented-out one with the `#` and blank lines its quoted value goes on over.
 *
 * @param text The file's content.
 * @returns The parts in the file's order; joined with a line break they give `text` back
 *   without its last line break.
 */
export function parseEnv(text: string): EnvPart[] {
  const lines = text.split('\n')
  if (lines.at(-1) === '') lines.pop()
  // A file saved with CRLF keeps its `\r` in `raw`; the patterns read each line without it.
  const bare = lines.map((line) => line.replace(/\r$/, ''))
  const parts: EnvPart[] = []
  for (let index = 0; index < lines.length; index++) {
    const assignment = ASSIGNMENT.exec(bare[index])
    if (assignment !== null) {
      const rest = bare.slice(index)
      const escaped = lastLineOf(rest, assignment[2], true)
      const plain = lastLineOf(rest, assignment[2], false)
      const last = index + (escaped ?? 0)
      const isSpacesAlone = assignment[2] !== '' && assignment[2].trim() === ''
      parts.push({
        hasUnclearEnd: escaped === null || escaped !== plain || isSpacesAlone,
        kind: 'variable',
        line: index + 1,
        name: assignment[1],
        raw: lines.slice(index, last + 1).join('\n'),
      })
      index = last
      continue
    }
    const commented = COMMENTED_ASSIGNMENT.exec(bare[index])
    if (commented !== null) {
      // An editor that comments out a block leaves its blank lines as they are.
      let end = index + 1
      while (
        end < lines.length &&
        (COMMENT_MARK.test(bare[end]) || bare[end].trim() === '')
      ) {
        end++
      }
      const block = bare
        .slice(index, end)
        .map((line) => line.replace(COMMENT_MARK, ''))
      const last = index + (lastLineOf(block, commented[2], true) ?? 0)
      parts.push({
        kind: 'commented',
        line: index + 1,
        name: commented[1],
        raw: lines.slice(index, last + 1).join('\n'),
      })
      index = last
      continue
    }
    parts.push({ kind: 'text', line: index + 1, raw: lines[index] })
  }
  return parts
}

/**
 * The assignments whose value has no clear end, as {@link printable} names them.
 *
 * @param parts The file's parts.
 * @returns Their names or lines, in the file's order.
 */
export function unclearNames(parts: EnvPart[]): string[] {
  const names = new Set<string>()
  for (const part of parts) {
    if (part.kind === 'variable' && part.hasUnclearEnd) {
      names.add(printable(part.name, part.line))
    }
  }
  return [...names]
}

/**
 * The names a file assigns more than once, each once, as {@link printable} names the repeat.
 *
 * @param parts The file's parts.
 * @returns The repeated names or lines, in the order they first repeat.
 */
export function repeatedNames(parts: EnvPart[]): string[] {
  const seen = new Set<string>()
  const repeated = new Map<string, string>()
  for (const part of parts) {
    if (part.kind !== 'variable') continue
    if (seen.has(part.name) && !repeated.has(part.name)) {
      repeated.set(part.name, printable(part.name, part.line))
    }
    seen.add(part.name)
  }
  return [...repeated.values()]
}

/**
 * Rebuilds `.env` on its example: the example's comments and order, `.env`'s values, the
 * example's value for a variable `.env` lacks, and at the end under {@link EXTRA_NOTE}, in
 * `.env`'s order, everything else of `.env` that is no comment and not in the example word for
 * word: its other variables, its commented-out assignments, such as a second value kept aside,
 * and any line it does not read as either. Its plain comments and blank lines give way to the
 * example's, the comments named in `dropped`, and a note left by an earlier run is not kept
 * twice.
 *
 * @param example The content of `.env.example`.
 * @param env The content of `.env`, or `null` when it does not exist.
 * @returns The new content, which names were added or kept apart, and which comments dropped.
 */
export function syncEnv(example: string, env: string | null): EnvSync {
  const envParts = env === null ? [] : parseEnv(env)
  const values = new Map<string, string>()
  for (const part of envParts) {
    if (part.kind === 'variable') values.set(part.name, part.raw)
  }

  const named = new Set<string>()
  const exampleTexts = new Set<string>()
  const added: string[] = []
  const lines: string[] = []
  for (const part of parseEnv(example)) {
    if (part.kind !== 'variable') {
      exampleTexts.add(part.raw.trim())
      lines.push(part.raw)
      continue
    }
    named.add(part.name)
    const value = values.get(part.name)
    if (value === undefined && env !== null) {
      added.push(printable(part.name, part.line))
    }
    lines.push(value ?? part.raw)
  }

  const extra: string[] = []
  const kept: string[] = []
  const dropped: number[] = []
  for (const part of envParts) {
    if (part.kind === 'variable') {
      if (named.has(part.name)) continue
      extra.push(printable(part.name, part.line))
      kept.push(part.raw)
      continue
    }
    const trimmed = part.raw.trim()
    if (exampleTexts.has(trimmed) || trimmed === EXTRA_NOTE) continue
    if (part.kind === 'commented') {
      const name = printable(part.name, part.line)
      extra.push(name.startsWith('line ') ? name : `# ${name}`)
    } else if (trimmed === '') {
      continue
    } else if (trimmed.startsWith('#')) {
      dropped.push(part.line)
      continue
    } else {
      extra.push(`line ${part.line}`)
    }
    kept.push(part.raw)
  }
  if (kept.length > 0) {
    while (lines.at(-1)?.trim() === '') lines.pop()
    lines.push('', EXTRA_NOTE, ...kept)
  }

  return { added, dropped, extra, text: `${lines.join('\n')}\n` }
}

/**
 * What the rebuilt file would change for the apps, read as they read it, with Node's own parser
 * (`--env-file`, and Vite for the web): every variable `.env` held must keep its value, and every
 * other must have the example's. It is the last check before a write, so that a case the
 * script's own reading gets wrong leaves the file alone rather than changing a value.
 *
 * @param example The content of `.env.example`.
 * @param env The content of `.env`, or `null` when it does not exist.
 * @param rebuilt The content {@link syncEnv} made.
 * @returns The names whose value would change, a name that may be a value counted apart.
 */
export function changedNames(
  example: string,
  env: string | null,
  rebuilt: string,
): string[] {
  const before = parseWithNode(env ?? '')
  const after = parseWithNode(rebuilt)
  const fromExample = parseWithNode(example)
  const names = new Set([...Object.keys(before), ...Object.keys(after)])
  const changed: string[] = []
  let unprintable = 0
  for (const name of names) {
    const expected = name in before ? before[name] : fromExample[name]
    if (after[name] === expected) continue
    if (PRINTABLE_NAME.test(name)) {
      changed.push(name)
    } else {
      unprintable++
    }
  }
  if (unprintable > 0) changed.push(`${unprintable} more`)
  return changed
}

/**
 * The tracked `.env.example` files of the repository.
 *
 * @param root The repository's root.
 * @returns Paths relative to the root.
 */
function trackedExamples(root: string): string[] {
  const output = execFileSync(
    'git',
    ['ls-files', '--', '.env.example', '**/.env.example'],
    { cwd: root, encoding: 'utf8' },
  )
  return output.split('\n').filter((line) => line !== '')
}

/**
 * Whether a path relative to the root lies in a folder relative to it; every path lies in the
 * root, which is the empty folder.
 *
 * @param path The path.
 * @param folder The folder.
 * @returns True when `path` is under `folder`.
 */
export function isInFolder(path: string, folder: string): boolean {
  return folder === '' || path.startsWith(`${folder}/`)
}

function main(): void {
  const parameters = process.argv.slice(2)
  const unknown = parameters.filter(
    (parameter) => parameter.startsWith('-') && parameter !== '--check',
  )
  if (unknown.length > 0) {
    console.error(
      `Unknown option ${unknown.join(', ')}; only --check is known.`,
    )
    process.exit(1)
  }
  const isCheck = parameters.includes('--check')
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], {
    encoding: 'utf8',
  }).trim()
  // pnpm runs the script from the root and leaves the folder it was typed in as INIT_CWD.
  const typedIn = process.env.INIT_CWD ?? process.cwd()
  const folders = parameters
    .filter((parameter) => parameter !== '--check')
    .map((folder) => relative(root, resolve(typedIn, folder)))

  let isAnyChange = false
  let isAnyRefused = false
  const all = trackedExamples(root)
  let found = all
  if (folders.length > 0) {
    found = all.filter((path) =>
      folders.some((folder) => isInFolder(path, folder)),
    )
    for (const folder of folders) {
      if (all.some((path) => isInFolder(path, folder))) continue
      console.log(`${folder || '.'}: no tracked .env.example there`)
      isAnyRefused = true
    }
  }

  for (const examplePath of found) {
    const envPath = join(dirname(examplePath), '.env')
    const absolute = join(root, envPath)
    if (lstatSync(absolute, { throwIfNoEntry: false })?.isSymbolicLink()) {
      console.log(`${envPath}: left alone, it is a symbolic link`)
      isAnyRefused = true
      continue
    }
    const env = existsSync(absolute) ? readFileSync(absolute, 'utf8') : null
    const parts = env === null ? [] : parseEnv(env)
    const repeated = repeatedNames(parts)
    if (repeated.length > 0) {
      console.log(
        `${envPath}: left alone, it assigns ${repeated.join(', ')} more than once`,
      )
      isAnyRefused = true
      continue
    }
    const unclear = unclearNames(parts)
    if (unclear.length > 0) {
      console.log(
        `${envPath}: left alone, where the value of ${unclear.join(', ')} ends is unclear`,
      )
      isAnyRefused = true
      continue
    }

    const example = readFileSync(join(root, examplePath), 'utf8')
    const result = syncEnv(example, env)
    if (result.text === env) {
      console.log(`${envPath}: up to date`)
      continue
    }
    const changed = changedNames(example, env, result.text)
    if (changed.length > 0) {
      console.log(
        `${envPath}: left alone, the rebuilt file would read ${changed.join(', ')} differently`,
      )
      isAnyRefused = true
      continue
    }
    isAnyChange = true
    const notes = [
      env === null ? 'created' : 'comments and order from the example',
    ]
    if (result.added.length > 0) notes.push(`added ${result.added.join(', ')}`)
    if (result.extra.length > 0)
      notes.push(`kept at the end ${result.extra.join(', ')}`)
    if (result.dropped.length > 0) {
      const dropped = result.dropped.map((line) => `line ${line}`).join(', ')
      notes.push(`comments the example lacks dropped: ${dropped}`)
    }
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
    // The umask narrows the mode a new file is created with.
    chmodSync(temporary, mode)
    renameSync(temporary, absolute)
  }

  if (isAnyRefused || (isCheck && isAnyChange)) process.exit(1)
}

if (import.meta.main) main()
