import { readFile } from 'node:fs/promises'

/*
 * One screen out of a design document, by its id — `7g`, not `Detail Faktury CZ.dc.html` — or
 * one card out of `Komponenty.dc.html`, by its name.
 *
 * A `.dc.html` runs to 30–130 kB and a question about the app needs one screen of it. Reading one
 * from its artifact saves it to a file without putting it into the conversation. This reads that
 * file and prints only what was asked for, so the document costs a `grep` rather than a subagent
 * that reads all of it to hand back a paragraph.
 *
 *   pnpm design:screen <file>                  the screens it holds, one per line
 *   pnpm design:screen <file> 7g [9g …]        each screen as text, notes included
 *   pnpm design:screen <file> 7g --notes       only the screen's notes
 *   pnpm design:screen <file> 7g --html        the markup, for a grid or a style
 *   pnpm design:screen <file> Popover          a component card, by name or spec id
 *
 * The anchors are the documents' own. A screen is `<div class="dv-opt" id="7g">`, its label the
 * first `<span>` after its `dv-oid` link (or a `dv-olabel`), and its notes the
 * `<p class="dv-note">` that follow it up to the next screen; a note before a turn's first screen
 * is about the turn. A card is `<div class="spec">`, named by its `spec-nm` and `spec-id`, with
 * `<p class="spec-note">` for notes. `Tokeny` and `Flow` have neither and are read whole.
 */

export type Screen = {
  html: string
  id: string
  label: string
}

/** Where a unit starts, what it is called, and whether it is a screen or a card. */
type Start = { at: number; id: string; label: string | null }

const SCREEN = /<div class="dv-opt"[^>]*\bid="([^"]+)"/g
const CARD =
  /<div class="spec[ "][^>]*>\s*<div class="spec-hd"><span class="spec-nm">([^<]*)<\/span><span class="spec-id">([^<]*)</g
const NOTE = /<p class="(?:dv|spec)-note"[^>]*>[\s\S]*?<\/p>/g
const TURN = '<section class="dv-turn"'
const LABEL = /class="dv-oid"[^>]*>[^<]*<\/a>\s*<span[^>]*>([\s\S]*?)<\/span>/
const OLD_LABEL = /class="dv-olabel"[^>]*>([\s\S]*?)<\/div>/

/**
 * Every screen and card, in document order. Each one runs to the next one or to the next turn,
 * whichever comes first, so the notes after a turn's last screen are not handed to the first
 * screen of the next turn. Not to the next `</section>`: the drawings are built of sections too.
 */
export function screensIn(document: string): Screen[] {
  let starts: Start[] = [
    ...[...document.matchAll(SCREEN)].map((match) => ({
      at: match.index,
      id: match[1]!,
      label: null,
    })),
    ...[...document.matchAll(CARD)].map((match) => ({
      at: match.index,
      id: match[2]!.trim(),
      label: match[1]!.trim(),
    })),
  ].sort((left, right) => left.at - right.at)

  return starts.map(({ at, id, label }, index) => {
    let next = starts[index + 1]?.at ?? document.length
    let turn = document.indexOf(TURN, at)
    let html = document.slice(at, turn === -1 ? next : Math.min(next, turn))
    let drawn = label ?? (LABEL.exec(html) ?? OLD_LABEL.exec(html))?.[1] ?? ''

    return { html, id, label: textOf(drawn).replace(/\s+/g, ' ').trim() }
  })
}

/** A screen by its id, or a card by its id or its name — `popover` finds *Popover*. */
export function findScreen(screens: readonly Screen[], wanted: string): Screen | undefined {
  let folded = wanted.toLowerCase()
  return (
    screens.find((screen) => screen.id === wanted) ??
    screens.find(
      (screen) => screen.id.toLowerCase() === folded || screen.label.toLowerCase() === folded,
    )
  )
}

export function notesOf(screen: Screen): string[] {
  return [...screen.html.matchAll(NOTE)].map((match) => textOf(match[0]).trim())
}

/** Markup to reading text: blocks become lines, tags go, the entities the documents use decode. */
export function textOf(html: string): string {
  return html
    .replace(/<(style|script)\b[\s\S]*?<\/\1>/g, '')
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|section)>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n[\s]*/g, '\n')
    .trim()
}

async function main(): Promise<void> {
  let [file, ...rest] = process.argv.slice(2)
  if (file === undefined) {
    console.error('Usage: pnpm design:screen <file> [<screen id> …] [--notes | --html]')
    process.exitCode = 1
    return
  }

  let wantsNotes = rest.includes('--notes')
  let wantsHtml = rest.includes('--html')
  let ids = rest.filter((arg) => !arg.startsWith('--'))
  let screens = screensIn(await readFile(file, 'utf8'))

  if (ids.length === 0) {
    for (let screen of screens) {
      console.log(`${screen.id}\t${notesOf(screen).length} notes\t${screen.label}`)
    }
    return
  }

  for (let id of ids) {
    let screen = findScreen(screens, id)
    if (screen === undefined) {
      console.error(
        `No screen ${id} — this document holds ${screens.map((screen) => screen.id).join(', ')}`,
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
