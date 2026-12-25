/**
 * What a person wrote in a reply, apart from the e-mail quoted in it.
 *
 * `SCRIPT__Mail__Reply_Check` cuts the quote off a reply written above it. A reply with text under
 * the quote it hands over whole, and what stands there is often an objection to it. The lines it
 * knows to be quoted have a `>` each, from the mail client or, where Outlook and Seznam mark none,
 * from the script, which compared them with the e-mail that was sent.
 */

export type ReplyPart =
  | { kind: 'own'; text: string }
  | { kind: 'quoted'; /** Without the blank ones. */ lineCount: number; text: string }

/** The lines of a reply as they came, each run either the person's own or quoted. */
export type ReplyRun = {
  /** How many lines from the start say who wrote the quoted e-mail and when. */
  introLength: number
  kind: ReplyPart['kind']
  lines: string[]
}

const QUOTED_LINE = /^\s*>/
const QUOTE_MARK = /^\s*> ?/

/** A mail client wraps its „Dne 24. 12. 2026 v 9:12 odesílatel … napsal:“ over this many lines. */
const INTRO_LINES = 3
const INTRO_START =
  /^\s*(?:(?:dne|on)\s.*\d|(?:(?:po|út|st|čt|pá|so|ne)\s+)?\d{1,2}\.\s?\d{1,2}\.)/i
/** Stands beside the date in an introduction, and tells it from „Dne 3. 12. jsem obrázek stáhl“. */
const CLOCK_TIME = /\d{1,2}:\d{2}/
const INTRO_VERB = /(?:napsala?|napsal\(a\)|wrote)\s?:$/i

/** What Outlook and Seznam write over a quote instead: a header a line, each at most once. */
const HEADER_LINES = [
  /^\s*(?:od|from|von):\s*\S/i,
  /^\s*(?:předmět|predmet|subject|betreff):\s*\S/i,
  /^\s*(?:odesláno|datum|odoslané|dátum|sent|date|gesendet):.*\d/i,
  /^\s*(?:komu|to|an):\s*\S/i,
  /^\s*(?:kopie|kópia|cc):\s*\S/i,
  /^\s*(?:důležitost|dôležitosť|importance|wichtigkeit|priorita|priority):\s*\S/i,
]
const HEADER_SEPARATOR =
  /^\s*(?:_{5,}|-{2,}\s*(?:původní zpráva|původní e-mail|original message)\s*-{2,})\s*$/i

function isBlank(line: string): boolean {
  return line.trim() === ''
}

/** Whether a mail client ends its introduction here: „… napsal:“, or an address and a colon. */
function endsIntro(line: string): boolean {
  let words = line.trim()
  return INTRO_VERB.test(words) || (words.endsWith(':') && words.includes('@'))
}

/**
 * Where the introduction ending on this line begins, or `null`. One whose first line is not found
 * stays on the screen: the words above its last line may be the person's.
 */
function introStart(lines: readonly string[], end: number): number | null {
  for (let index = end; index > end - INTRO_LINES && index >= 0; index -= 1) {
    let line = lines[index] ?? ''
    if (isBlank(line)) return null
    if (INTRO_START.test(line) && CLOCK_TIME.test(line)) return index
  }
  return null
}

/**
 * Where the block of headers ending on this line begins, its separator included, or -1. It has to
 * say whose e-mail follows and what about, and to hold nothing but headers: a line of another kind,
 * or a header for the second time, may be the person's.
 */
function headerBlockStart(lines: readonly string[], end: number): number {
  let seen = new Set<number>()
  let start = end + 1
  for (let index = end; index >= 0; index -= 1) {
    let header = HEADER_LINES.findIndex((pattern) => pattern.test(lines[index] ?? ''))
    if (header === -1 || seen.has(header)) break
    seen.add(header)
    start = index
  }
  if (seen.size < 3 || !seen.has(0) || !seen.has(1)) return -1
  let above = lines.findLastIndex((line, index) => index < start && !isBlank(line))
  return HEADER_SEPARATOR.test(lines[above] ?? '') ? above : start
}

/** Continues the runs with these lines, by the mark alone. A blank line goes to the run after it. */
function addByMark(runs: ReplyRun[], lines: readonly string[]): ReplyRun[] {
  let blank: string[] = []
  let current = runs.at(-1)
  for (let line of lines) {
    if (isBlank(line)) {
      blank.push(line)
      continue
    }
    let kind: ReplyPart['kind'] = QUOTED_LINE.test(line) ? 'quoted' : 'own'
    if (current === undefined || kind !== current.kind) {
      current = { introLength: 0, kind, lines: [] }
      runs.push(current)
    }
    /* One by one: a mail may have more blank lines than a call takes arguments. */
    for (let skipped of blank) current.lines.push(skipped)
    current.lines.push(line)
    blank = []
  }
  return runs
}

/** The runs of any text by the `>` marks alone, for shortening it: too little to hide a line by. */
export function markedRuns(text: string): ReplyRun[] {
  return addByMark([], text.split(/\r?\n/))
}

/**
 * The runs of a reply, or `null` when it holds no quote known for certain: the first `>` line has
 * to stand under a line or a block of headers in which a mail client says whose e-mail follows, and
 * the person has to have written something below it. Whatever is not certain is the person's own,
 * since a line hidden by mistake may be the one that takes a consent back. Under a known quote every
 * line with `>` counts as quoted: the person's words on one cannot be told from the e-mail's.
 */
export function replyRuns(text: string): ReplyRun[] | null {
  let lines = text.split(/\r?\n/)
  let firstQuoted = lines.findIndex((line) => QUOTED_LINE.test(line))
  if (firstQuoted === -1) return null
  let introEnd = lines.findLastIndex((line, index) => index < firstQuoted && !isBlank(line))
  if (introEnd === -1) return null
  let start = headerBlockStart(lines, introEnd)
  if (start === -1) {
    if (!endsIntro(lines[introEnd] ?? '')) return null
    start = introStart(lines, introEnd) ?? firstQuoted
  }

  let runs: ReplyRun[] = []
  if (start > 0) runs.push({ introLength: 0, kind: 'own', lines: lines.slice(0, start) })
  let quoted: ReplyRun = {
    introLength: start === firstQuoted ? 0 : introEnd - start + 1,
    kind: 'quoted',
    lines: lines.slice(start, firstQuoted),
  }
  runs.push(quoted)
  addByMark(runs, lines.slice(firstQuoted))
  return runs.some((run, index) => run.kind === 'own' && index > runs.indexOf(quoted)) ? runs : null
}

/** The parts of a reply for a screen, in the order they were written, or `null` as `replyRuns`. */
export function replyParts(text: string): ReplyPart[] | null {
  let runs = replyRuns(text)
  if (runs === null) return null
  return runs.flatMap((run): ReplyPart[] => {
    let shown = run.lines.map((line) =>
      run.kind === 'quoted' ? line.replace(QUOTE_MARK, '') : line,
    )
    let part = shown.join('\n').trim()
    if (run.kind === 'own') return part === '' ? [] : [{ kind: 'own', text: part }]
    let lineCount = shown.filter((line) => !isBlank(line)).length
    return lineCount === 0 ? [] : [{ kind: 'quoted', lineCount, text: part }]
  })
}
