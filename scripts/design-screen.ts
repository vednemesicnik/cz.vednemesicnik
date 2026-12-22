import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

/**
 * Prints one screen out of a saved page of a design canvas, by its anchor.
 *
 * A canvas page runs to tens of kilobytes and a question about an app needs one
 * screen of it. Reading a page from its artifact saves it to a file without
 * putting it into the conversation; this reads that file and prints only what
 * was asked for. The canvases of all the apps are drawn in the one markup it
 * reads.
 *
 * Usage:
 *   pnpm design:screen <file>                 the screens it holds, one per line
 *   pnpm design:screen <file> 22a [22b …]     each screen as text, notes included
 *   pnpm design:screen <file> 22a --notes     only the screen's notes
 *   pnpm design:screen <file> 22a --html      the markup, for a grid or a style
 *
 * A screen is `<section id="22a" class="sec">` and runs to its own closing tag.
 * Its label is the section's `.ht` heading, or its `.kick` line where it has no
 * heading. Its notes are the paragraphs and list items of the `.dec` decision
 * blocks and the `.anno` notes that do not print. The classes are the page chrome
 * in a canvas's `project/navrh.css`.
 */

export type Screen = {
  html: string
  id: string
  label: string
}

const SCREEN = /<section\b[^>]*\bid="([^"]+)"[^>]*\bclass="sec[" ]/g
const HEADING = /<span class="ht"[^>]*>([\s\S]*?)<\/span>/
const KICKER = /<span class="kick"[^>]*>([\s\S]*?)<\/span>/
const DECISION_BLOCK = /^<[a-z]+\b[^>]*\bclass="dec[" ]/
const DECISION_BLOCK_OR_NOTE = /<([a-z]+)\b[^>]*\bclass="(?:dec|anno)[" ]/g
const DECISION_OR_NOTE = /<(p\b|li\b|[a-z]+\b(?=[^>]*\bclass="anno[" ]))/g

/** Index just past the tag that closes the element opened at `start`. */
const elementEnd = (
  document: string,
  start: number,
  tagName: string,
): number => {
  const tags = new RegExp(`<${tagName}\\b|</${tagName}>`, 'g')
  tags.lastIndex = start

  let depth = 0
  for (let tag = tags.exec(document); tag !== null; tag = tags.exec(document)) {
    depth += tag[0].startsWith('</') ? -1 : 1
    if (depth === 0) return tags.lastIndex
  }
  return document.length
}

/**
 * The outermost elements whose opening tag matches, in document order; one
 * inside another is read with it. The pattern's first group is the tag's name.
 */
const elementsIn = (html: string, opening: RegExp): string[] => {
  const elements: string[] = []
  let readTo = 0

  for (const match of html.matchAll(opening)) {
    if (match.index < readTo) continue

    readTo = elementEnd(html, match.index, match[1])
    elements.push(html.slice(match.index, readTo))
  }
  return elements
}

/**
 * Finds every screen in document order. A drawn page nests `<section>`s of its
 * own, so a screen ends at its own closing tag, and never past the next screen.
 *
 * @param document - The page's HTML.
 * @returns The screens with their anchor, label and markup.
 */
export const screensIn = (document: string): Screen[] => {
  const starts = [...document.matchAll(SCREEN)]

  return starts.map((start, index) => {
    const next = starts[index + 1]?.index ?? document.length
    const end = Math.min(next, elementEnd(document, start.index, 'section'))
    const html = document.slice(start.index, end)
    const label = HEADING.exec(html) ?? KICKER.exec(html)

    return {
      html,
      id: start[1],
      label: textOf(label?.[1] ?? '').replace(/\s+/g, ' '),
    }
  })
}

/**
 * Finds a screen by its anchor, or by its label, ignoring case.
 *
 * @param screens - The screens {@link screensIn} returned.
 * @param wanted - An anchor such as `22a`, or a screen's label.
 * @returns The screen, or `undefined` when none matches.
 */
export const findScreen = (
  screens: readonly Screen[],
  wanted: string,
): Screen | undefined => {
  const folded = wanted.toLowerCase()
  return (
    screens.find((screen) => screen.id === wanted) ??
    screens.find(
      (screen) =>
        screen.id.toLowerCase() === folded ||
        screen.label.toLowerCase() === folded,
    )
  )
}

/**
 * Lists a screen's notes as text, in document order.
 *
 * @param screen - One of the screens {@link screensIn} returned.
 * @returns One string per paragraph or list item of a decision block and per note.
 */
export const notesOf = (screen: Screen): string[] =>
  elementsIn(screen.html, DECISION_BLOCK_OR_NOTE)
    .flatMap((html) =>
      DECISION_BLOCK.test(html) ? elementsIn(html, DECISION_OR_NOTE) : [html],
    )
    .map(textOf)
    .filter((note) => note !== '')

/**
 * Turns markup into reading text: blocks become lines, tags go, and the
 * entities the pages use are decoded.
 *
 * @param html - Any fragment of a page.
 * @returns Plain text, one block to a line.
 */
export const textOf = (html: string): string =>
  html
    .replace(/<(style|script)\b[\s\S]*?<\/\1>/g, '')
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|section|aside|header)>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number(code)),
    )
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n\s*/g, '\n')
    .trim()

const main = async (): Promise<void> => {
  const [file, ...rest] = process.argv.slice(2)
  if (file === undefined) {
    console.error(
      'Usage: pnpm design:screen <file> [<screen id> …] [--notes | --html]',
    )
    process.exitCode = 1
    return
  }

  const wantsNotes = rest.includes('--notes')
  const wantsHtml = rest.includes('--html')
  if (wantsNotes && wantsHtml) {
    console.error('Use either --notes or --html, not both.')
    process.exitCode = 1
    return
  }
  const identifiers = rest.filter((argument) => !argument.startsWith('--'))
  // `pnpm -w design:screen` in an app's folder runs here in the root; a relative
  // path means the folder the command was typed in, which pnpm keeps in INIT_CWD.
  const filePath = resolve(process.env.INIT_CWD ?? process.cwd(), file)
  const screens = screensIn(await readFile(filePath, 'utf8'))

  if (identifiers.length === 0) {
    for (const screen of screens) {
      console.log(
        `${screen.id}\t${notesOf(screen).length} notes\t${screen.label}`,
      )
    }
    return
  }

  for (const identifier of identifiers) {
    const screen = findScreen(screens, identifier)
    if (screen === undefined) {
      console.error(
        `No screen ${identifier} — this page holds ${screens.map((candidate) => candidate.id).join(', ')}`,
      )
      process.exitCode = 1
      continue
    }

    console.log(`=== ${screen.id} · ${screen.label}`)
    if (wantsHtml) console.log(screen.html)
    else if (wantsNotes) console.log(notesOf(screen).join('\n\n'))
    else console.log(textOf(screen.html))
  }
}

if (import.meta.main) await main()
