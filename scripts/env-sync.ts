import { isUtf8 } from 'node:buffer'
import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  constants,
  copyFileSync,
  lstatSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv as parseWithNode } from 'node:util'

/*
 * Brings every `.env` up to date with the `.env.example` beside it, so a variable a PR adds or a
 * comment it rewrites reaches the local file without copying it by hand. The example gives the
 * order and every comment; `.env` gives every value it has, byte for byte. A variable the
 * example names and `.env` lacks comes in with the example's value, usually empty. Whatever else
 * `.env` holds (a variable the example does not name, a commented-out assignment, a comment of
 * its own, a line it cannot read) stays, moved under a note at the end, since it may be a secret
 * nobody wants lost. Only a comment that the example has, or had at some point of its Git
 * history, gives way to the example's. A `.env` that does not exist yet is created from its
 * example.
 *
 * It prints the example's names and line numbers, never values: a name the example does not
 * have, which a key ending in `=` can pass for, is printed as its line. Before it changes a
 * `.env`, it copies it to `.env.backup` beside it, which holds the file as it was before the last
 * run that changed it. The root's `.gitignore` ignores every `.env.*` but `.env.example` and
 * `.dockerignore` every `.env.*`, so neither the backup nor the temporary files can be committed
 * or reach an image. Both keep the file's mode, and the files are replaced by a rename, which
 * follows no symbolic link.
 *
 * A `.env` it cannot rebuild safely is left alone and named: one that is a symbolic link, is not
 * UTF-8, assigns a name twice, or has a value whose end is unclear (a quoted one that never
 * closes or that Node's `--env-file` and dotenv may close on different lines, or one of spaces
 * alone, which Node reads as the next line), since moved, such a value would take in the lines
 * after it; and one beside a `.env.backup` that is not a plain file, or an example with any of
 * these faults. Last, before it writes, it reads the old file and the new one with Node's own
 * parser, as every app reads its `.env` (`--env-file`, and Vite for the web), and leaves the file
 * alone if any value would read differently. dotenv (the web's Prisma CLI) and Docker Compose
 * (`docker/local/.env`) are not compared.
 *
 * Usage: `pnpm -w env:sync [--check] [folder…]`, a folder relative to where it is typed. With no
 * folder, every tracked `.env.example` of the repository the script is in. `--check` writes
 * nothing, says what would change and exits with 1 when something would; a `.env` left alone or
 * not written, or a folder without an example, also exits with 1.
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
       * True when a quoted value never closes, may end on another line for Node's `--env-file`,
       * which closes it at the first quote, than for dotenv, which may skip one after a
       * backslash, or is spaces alone, which Node reads as the line after it.
       */
      hasUnclearEnd: boolean
    }

/** What syncing one `.env` with its example gives. */
export type EnvSync = {
  /** The variables the example names and `.env` did not have. */
  added: string[]
  /**
   * What `.env` holds and the example does not, kept at the end, as {@link labelOf} names it: by
   * its line, or a commented-out assignment of a name the example has as `# NAME`.
   */
  extra: string[]
  text: string
}

/** The note that what `.env` holds and the example does not stands under. */
export const EXTRA_NOTE =
  '# Not in .env.example: kept by `pnpm env:sync` so that no value is lost. Delete what is no longer used.'

// The name is whatever stands before the first `=`, without the spaces and tabs around it and
// an `export ` before it, as Node's `--env-file` reads it.
const ASSIGNMENT = /^[ \t]*(?:export +)?([^ \t=#](?:[^=]*[^ \t=])?)[ \t]*=(.*)$/

const COMMENTED_ASSIGNMENT =
  /^[ \t]*#+[ \t]*(?:export +)?([^ \t=#](?:[^=]*[^ \t=])?)[ \t]*=(.*)$/

const COMMENT_MARK = /^[ \t]*#+[ \t]?/

// Two backslashes before a quote: dotenv may read the second as escaping the quote.
const DOUBLE_BACKSLASH_QUOTE = /\\\\["'`]/

const SCRIPT_FOLDER = dirname(fileURLToPath(import.meta.url))

/**
 * How the output names an assignment: by its name when the example has it, since the example is
 * public, otherwise by its line, since what stands before `=` may be a value.
 *
 * @param name What stands before `=`.
 * @param line The number of the assignment's first line.
 * @param exampleNames The names the example assigns.
 * @returns The name, or `line N`.
 */
export function labelOf(
  name: string,
  line: number,
  exampleNames: Set<string>,
): string {
  return exampleNames.has(name) ? name : `line ${line}`
}

/**
 * Where a quoted value that opens on the first line closes, as the index of the line that
 * holds its closing quote; the first line itself when the value is not quoted.
 *
 * @param lines The value's lines, the first of them from the assignment.
 * @param value What follows the `=` on the assignment's line.
 * @param isEscapeAware Whether a backslash can keep a quote from closing, as in dotenv.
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
export function splitEnv(text: string): EnvPart[] {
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
      const value = [assignment[2], ...bare.slice(index + 1, last + 1)].join(
        '\n',
      )
      const isSpacesAlone = value !== '' && value.trim() === ''
      parts.push({
        hasUnclearEnd:
          escaped === null ||
          escaped !== plain ||
          isSpacesAlone ||
          DOUBLE_BACKSLASH_QUOTE.test(value),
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
 * The names a file assigns.
 *
 * @param parts The file's parts.
 * @returns The names of its variables.
 */
export function assignedNames(parts: EnvPart[]): Set<string> {
  const names = new Set<string>()
  for (const part of parts) {
    if (part.kind === 'variable') names.add(part.name)
  }
  return names
}

/**
 * The assignments whose value has no clear end, as {@link labelOf} names them.
 *
 * @param parts The file's parts.
 * @param exampleNames The names the example assigns.
 * @returns Their names or lines, in the file's order.
 */
export function unclearNames(
  parts: EnvPart[],
  exampleNames: Set<string>,
): string[] {
  const names = new Set<string>()
  for (const part of parts) {
    if (part.kind === 'variable' && part.hasUnclearEnd) {
      names.add(labelOf(part.name, part.line, exampleNames))
    }
  }
  return [...names]
}

/**
 * The names a file assigns more than once, each once, as {@link labelOf} names the repeat.
 *
 * @param parts The file's parts.
 * @param exampleNames The names the example assigns.
 * @returns The repeated names or lines, in the order they first repeat.
 */
export function repeatedNames(
  parts: EnvPart[],
  exampleNames: Set<string>,
): string[] {
  const seen = new Set<string>()
  const repeated = new Map<string, string>()
  for (const part of parts) {
    if (part.kind !== 'variable') continue
    if (seen.has(part.name) && !repeated.has(part.name)) {
      repeated.set(part.name, labelOf(part.name, part.line, exampleNames))
    }
    seen.add(part.name)
  }
  return [...repeated.values()]
}

/**
 * Rebuilds `.env` on its example: the example's comments and order, `.env`'s values, the
 * example's value for a variable `.env` lacks, and at the end under {@link EXTRA_NOTE}, in
 * `.env`'s order, everything else of `.env` that is not blank and that the example neither has
 * nor had word for word: its other variables, its commented-out assignments, such as a second
 * value kept aside, its own comments and any line it does not read. A note left by an earlier
 * run is not kept twice.
 *
 * @param example The content of `.env.example`.
 * @param env The content of `.env`, or `null` when it does not exist.
 * @param pastExampleLines The lines the example had at some point, trimmed.
 * @returns The new content and which names were added or kept apart.
 */
export function syncEnv(
  example: string,
  env: string | null,
  pastExampleLines: Set<string> = new Set(),
): EnvSync {
  const envParts = env === null ? [] : splitEnv(env)
  const exampleParts = splitEnv(example)
  const exampleNames = assignedNames(exampleParts)
  const values = new Map<string, string>()
  for (const part of envParts) {
    if (part.kind === 'variable') values.set(part.name, part.raw)
  }

  const exampleTexts = new Set<string>()
  const added: string[] = []
  const lines: string[] = []
  for (const part of exampleParts) {
    if (part.kind !== 'variable') {
      exampleTexts.add(part.raw.trim())
      lines.push(part.raw)
      continue
    }
    const value = values.get(part.name)
    if (value === undefined && env !== null) added.push(part.name)
    lines.push(value ?? part.raw)
  }

  const extra: string[] = []
  const kept: string[] = []
  for (const part of envParts) {
    if (part.kind === 'variable') {
      if (exampleNames.has(part.name)) continue
      extra.push(`line ${part.line}`)
      kept.push(part.raw)
      continue
    }
    const trimmed = part.raw.trim()
    if (
      trimmed === '' ||
      trimmed === EXTRA_NOTE ||
      exampleTexts.has(trimmed) ||
      pastExampleLines.has(trimmed)
    ) {
      continue
    }
    extra.push(
      part.kind === 'commented' && exampleNames.has(part.name)
        ? `# ${part.name}`
        : `line ${part.line}`,
    )
    kept.push(part.raw)
  }
  if (kept.length > 0) {
    while (lines.at(-1)?.trim() === '') lines.pop()
    lines.push('', EXTRA_NOTE, ...kept)
  }

  return { added, extra, text: `${lines.join('\n')}\n` }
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
 * @returns The example's names whose value would change, any other counted apart.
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
  let unnamed = 0
  for (const name of names) {
    const expected = name in before ? before[name] : fromExample[name]
    if (after[name] === expected) continue
    if (name in fromExample) {
      changed.push(name)
    } else {
      unnamed++
    }
  }
  if (unnamed > 0) changed.push(`${unnamed} more`)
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
 * Every line an example had in its Git history, trimmed, so that a comment `.env` copied from
 * an older example gives way to the new one.
 *
 * @param root The repository's root.
 * @param examplePath The example's path relative to the root.
 * @returns The lines its commits added or removed.
 */
function pastLinesOf(root: string, examplePath: string): Set<string> {
  const output = execFileSync(
    'git',
    ['log', '--follow', '--format=', '-p', '--', examplePath],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  const lines = new Set<string>()
  for (const line of output.split('\n')) {
    if (line.startsWith('+++') || line.startsWith('---')) continue
    if (line.startsWith('+') || line.startsWith('-')) {
      lines.add(line.slice(1).trim())
    }
  }
  return lines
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

/**
 * Reads a file that must be plain UTF-8 text.
 *
 * @param path The file's absolute path.
 * @returns Its content, `null` when it does not exist, or `undefined` when it is not UTF-8.
 */
function readText(path: string): string | null | undefined {
  const state = lstatSync(path, { throwIfNoEntry: false })
  if (state === undefined) return null
  const content = readFileSync(path)
  return isUtf8(content) ? content.toString('utf8') : undefined
}

/**
 * Why a `.env` or its example cannot be rebuilt safely, or nothing.
 *
 * @param parts The file's parts.
 * @param exampleNames The names the example assigns.
 * @returns The reason, or `null`.
 */
function faultOf(parts: EnvPart[], exampleNames: Set<string>): string | null {
  const repeated = repeatedNames(parts, exampleNames)
  if (repeated.length > 0) {
    return `it assigns ${repeated.join(', ')} more than once`
  }
  const unclear = unclearNames(parts, exampleNames)
  if (unclear.length > 0) {
    return `where the value of ${unclear.join(', ')} ends is unclear`
  }
  return null
}

/**
 * Writes the rebuilt `.env`: the old one copied to `.env.backup` first, each through a
 * temporary file renamed over its target, with the old file's mode or 0600 for a new one.
 *
 * @param absolute The `.env`'s absolute path.
 * @param text The new content.
 * @param isNew Whether the `.env` did not exist.
 */
function writeEnv(absolute: string, text: string, isNew: boolean): void {
  const mode = isNew ? 0o600 : lstatSync(absolute).mode & 0o777
  const backupTemporary = `${absolute}.backup.${process.pid}.tmp`
  const temporary = `${absolute}.${process.pid}.tmp`
  try {
    if (!isNew) {
      copyFileSync(absolute, backupTemporary, constants.COPYFILE_EXCL)
      chmodSync(backupTemporary, mode)
      renameSync(backupTemporary, `${absolute}.backup`)
    }
    writeFileSync(temporary, text, { flag: 'wx', mode })
    // The umask narrows the mode a new file is created with.
    chmodSync(temporary, mode)
    renameSync(temporary, absolute)
  } finally {
    rmSync(backupTemporary, { force: true })
    rmSync(temporary, { force: true })
  }
}

/**
 * The notes of a line of output.
 *
 * @param notes What to say.
 * @returns The notes in parentheses after a space, or nothing when there are none.
 */
function inParentheses(notes: string[]): string {
  return notes.length === 0 ? '' : ` (${notes.join('; ')})`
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
    cwd: SCRIPT_FOLDER,
    encoding: 'utf8',
  }).trim()
  // pnpm runs the script from the root and leaves the folder it was typed in as INIT_CWD.
  // Git gives the root with its symbolic links resolved, so the folder typed in is resolved too.
  const typedIn = realpathSync(process.env.INIT_CWD ?? process.cwd())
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
    const refuse = (reason: string) => {
      console.log(`${envPath}: left alone, ${reason}`)
      isAnyRefused = true
    }

    const exampleAbsolute = join(root, examplePath)
    if (lstatSync(exampleAbsolute).isSymbolicLink()) {
      refuse('its example is a symbolic link')
      continue
    }
    const example = readText(exampleAbsolute)
    if (typeof example !== 'string') {
      refuse('its example is not UTF-8')
      continue
    }
    const exampleParts = splitEnv(example)
    const exampleNames = assignedNames(exampleParts)
    const exampleFault = faultOf(exampleParts, exampleNames)
    if (exampleFault !== null) {
      refuse(`in its example ${exampleFault}`)
      continue
    }

    if (lstatSync(absolute, { throwIfNoEntry: false })?.isSymbolicLink()) {
      refuse('it is a symbolic link')
      continue
    }
    const backupState = lstatSync(`${absolute}.backup`, {
      throwIfNoEntry: false,
    })
    if (backupState !== undefined && !backupState.isFile()) {
      refuse('.env.backup beside it is not a plain file')
      continue
    }
    const env = readText(absolute)
    if (env === undefined) {
      refuse('it is not UTF-8')
      continue
    }
    const fault = env === null ? null : faultOf(splitEnv(env), exampleNames)
    if (fault !== null) {
      refuse(fault)
      continue
    }

    const result = syncEnv(example, env, pastLinesOf(root, examplePath))
    if (result.text === env) {
      console.log(`${envPath}: up to date`)
      continue
    }
    const changed = changedNames(example, env, result.text)
    if (changed.length > 0) {
      refuse(`the rebuilt file would read ${changed.join(', ')} differently`)
      continue
    }
    isAnyChange = true
    const notes: string[] = []
    if (env !== null) notes.push('comments and order from the example')
    if (result.added.length > 0) notes.push(`added ${result.added.join(', ')}`)
    if (result.extra.length > 0) {
      notes.push(`kept at the end ${result.extra.join(', ')}`)
    }
    if (isCheck) {
      const verb = env === null ? 'would be created' : 'would change'
      console.log(`${envPath}: ${verb}${inParentheses(notes)}`)
      continue
    }

    try {
      writeEnv(absolute, result.text, env === null)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? 'an error'
      console.log(`${envPath}: not written (${code}), the file is as it was`)
      isAnyRefused = true
      continue
    }
    if (env !== null) notes.push('the old one in .env.backup')
    const verb = env === null ? 'created' : 'updated'
    console.log(`${envPath}: ${verb}${inParentheses(notes)}`)
  }

  if (isAnyRefused || (isCheck && isAnyChange)) process.exit(1)
}

if (import.meta.main) main()
