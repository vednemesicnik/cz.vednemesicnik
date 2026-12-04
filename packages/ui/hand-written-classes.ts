import { readdir, readFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

/**
 * A design-system class as written: its block, then any element or modifier. A `/` or `@` before
 * it is a path, such as an import of the package's `vdm-logo/`, not a class.
 */
const CLASS_PATTERN = /(?<![\w/@-])vdm-[a-z0-9_-]*/g

/** The design system's one utility, which an app may write itself. */
const ALLOWED = new Set(['vdm-sr-only'])

/*
 * Comments are dropped by the line, since the repository's TypeScript offers no parser to a test.
 * A block comment is one that opens a line (`/*`, `{/*`) and runs to the line that closes it; a
 * line comment opens a line (`//`) or follows code after ` // `. A `/*` after code is not read as
 * a comment, so that a string such as `'image/*'` stays code; a ` // ` inside a string ends the
 * line early.
 */
const BLOCK_OPENS = /^\s*\{?\/\*/
const LINE_COMMENT = /^\s*\/\//
const TRAILING_COMMENT = /\s\/\/\s.*$/

/**
 * Counts the design system's classes a source writes by hand, by block or element. A modifier
 * (`vdm-btn--primary`) is not counted: it never stands without its block, so a change of variant
 * leaves the count alone. `vdm-sr-only` is allowed, and comments are skipped.
 *
 * @param source The text of a `.ts` or `.tsx` file.
 * @returns Each class written, with how many times.
 */
export function classesIn(source: string): Map<string, number> {
  let counts = new Map<string, number>()
  let isInBlock = false

  for (let line of source.split('\n')) {
    if (!isInBlock && BLOCK_OPENS.test(line)) isInBlock = true
    if (isInBlock) {
      if (line.includes('*/')) isInBlock = false
      continue
    }
    if (LINE_COMMENT.test(line)) continue

    for (let name of line.replace(TRAILING_COMMENT, '').match(CLASS_PATTERN) ?? []) {
      if (name.includes('--') || ALLOWED.has(name)) continue
      counts.set(name, (counts.get(name) ?? 0) + 1)
    }
  }

  return counts
}

/**
 * Lists the design system's classes the sources under a directory write by hand, the way each
 * app's `app/design-system-classes.test.ts` holds them. Tests and `node_modules` are skipped.
 *
 * @param directory The folder to read, an app's `app/`.
 * @returns Each file that writes a class, by its path under `directory`, with the counts of
 *   {@link classesIn}, the files and the classes sorted.
 */
export async function handWrittenClasses(
  directory: string,
): Promise<Record<string, Record<string, number>>> {
  let found: Record<string, Record<string, number>> = {}

  for (let path of (await sourcesUnder(directory)).toSorted()) {
    let counts = classesIn(await readFile(path, 'utf8'))
    if (counts.size === 0) continue

    found[relative(directory, path).split(sep).join('/')] = Object.fromEntries(
      [...counts].toSorted(([a], [b]) => a.localeCompare(b)),
    )
  }

  return found
}

/**
 * Compares what the sources write with the list an app's test holds.
 *
 * @param directory The folder to read, an app's `app/`.
 * @param listed The list the app's test holds, in the shape of {@link handWrittenClasses}.
 * @returns `added`, each class written more often than listed, and `gone`, each listed more often
 *   than written, as `file: class (written n, listed m)`.
 */
export async function compareHandWrittenClasses(
  directory: string,
  listed: Record<string, Record<string, number>>,
): Promise<{ added: string[]; gone: string[] }> {
  let written = await handWrittenClasses(directory)
  let added: string[] = []
  let gone: string[] = []

  for (let file of new Set([...Object.keys(written), ...Object.keys(listed)])) {
    for (let name of new Set([
      ...Object.keys(written[file] ?? {}),
      ...Object.keys(listed[file] ?? {}),
    ])) {
      let writtenCount = written[file]?.[name] ?? 0
      let listedCount = listed[file]?.[name] ?? 0
      let entry = `${file}: ${name} (written ${writtenCount}, listed ${listedCount})`
      if (writtenCount > listedCount) added.push(entry)
      if (writtenCount < listedCount) gone.push(entry)
    }
  }

  return { added, gone }
}

async function sourcesUnder(directory: string): Promise<string[]> {
  let paths: string[] = []

  for (let entry of await readdir(directory, { withFileTypes: true })) {
    let path = join(directory, entry.name)

    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules') paths.push(...(await sourcesUnder(path)))
    } else if (/\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      paths.push(path)
    }
  }

  return paths
}
