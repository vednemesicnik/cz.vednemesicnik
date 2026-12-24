/**
 * What a person wrote in a reply, apart from the e-mail quoted in it.
 *
 * `SCRIPT__Mail__Reply_Check` cuts the quote off a reply written above it. A reply with text under
 * a quoted line it hands over whole, the quote marked with `>` on each of its lines, and what
 * stands under the quote is often an objection to it.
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
const INTRO_VERB = /(?:napsala?|napsal\(a\)|wrote)\s?:$/i

function isBlank(line: string): boolean {
  return line.trim() === ''
}

/** Whether a mail client ends its introduction here: „… napsal:“, or an address and a colon. */
function endsIntro(line: string): boolean {
  let words = line.trim()
  return INTRO_VERB.test(words) || (words.endsWith(':') && words.includes('@'))
}

/**
 * The runs of a reply, or `null` when it holds no quote known for certain: the first `>` line has
 * to stand under a line in which a mail client says whose e-mail follows, and the person has to
 * have written something below it. Whatever is not certain is the person's own, since a line
 * hidden by mistake may be the one that takes a consent back. Words typed on a line the client
 * marked with `>` cannot be told from the quote.
 */
export function replyRuns(text: string): ReplyRun[] | null {
  let lines = text.split(/\r?\n/)
  let firstQuoted = lines.findIndex((line) => QUOTED_LINE.test(line))
  if (firstQuoted === -1) return null
  let introEnd = lines.findLastIndex((line, index) => index < firstQuoted && !isBlank(line))
  if (introEnd === -1 || !endsIntro(lines[introEnd] ?? '')) return null

  /* An introduction whose first line is not found stays on the screen: the words above its last
     line may be the person's. */
  let start = firstQuoted
  for (let index = introEnd; index > introEnd - INTRO_LINES && index >= 0; index -= 1) {
    let line = lines[index] ?? ''
    if (isBlank(line)) break
    if (!INTRO_START.test(line)) continue
    start = index
    break
  }

  let runs: ReplyRun[] = []
  if (start > 0) runs.push({ introLength: 0, kind: 'own', lines: lines.slice(0, start) })
  let quoted: ReplyRun = {
    introLength: start === firstQuoted ? 0 : introEnd - start + 1,
    kind: 'quoted',
    lines: lines.slice(start, firstQuoted),
  }
  runs.push(quoted)
  let blank: string[] = []
  let current = quoted
  for (let line of lines.slice(firstQuoted)) {
    if (isBlank(line)) {
      blank.push(line)
      continue
    }
    let kind: ReplyPart['kind'] = QUOTED_LINE.test(line) ? 'quoted' : 'own'
    if (kind !== current.kind) {
      current = { introLength: 0, kind, lines: [] }
      runs.push(current)
    }
    /* One by one: a mail may have more blank lines than a call takes arguments. */
    for (let skipped of blank) current.lines.push(skipped)
    current.lines.push(line)
    blank = []
  }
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
    return [
      { kind: 'quoted', lineCount: shown.filter((line) => !isBlank(line)).length, text: part },
    ]
  })
}
