import { type ReplyRun, replyRuns } from './reply-parts.ts'

/** More than any reply a person writes, and the most the queue will quote. */
export const REPLY_TEXT_LIMIT = 10_000

/** Stands for the quoted lines left out, marked as quoted itself. */
const GAP = '> …'

function lengthOf(lines: readonly string[]): number {
  return lines.reduce((sum, line) => sum + line.length + 1, 0)
}

/** The shortest a quoted run gets: who wrote it, and the gap. */
function shortestOf(run: ReplyRun): string[] {
  let shortest = [...run.lines.slice(0, run.introLength), GAP]
  return lengthOf(shortest) < lengthOf(run.lines) ? shortest : run.lines
}

/**
 * The reply's text as the database keeps it. When it is over the limit, the quoted e-mail gives
 * way to what the person wrote: a request with twenty artworks alone can be longer than the limit,
 * and an objection under it would be cut off.
 */
export function storedReplyText(text: string): string {
  if (text.length <= REPLY_TEXT_LIMIT) return text
  let runs = replyRuns(text)
  if (runs === null) return text.slice(0, REPLY_TEXT_LIMIT)

  let shortened = runs.map((run) => (run.kind === 'own' ? run.lines : shortestOf(run)))
  let room = REPLY_TEXT_LIMIT - shortened.reduce((sum, lines) => sum + lengthOf(lines), 0)
  let kept = runs.map((run, index) => {
    let shortest = shortened[index] ?? []
    if (shortest === run.lines) return run.lines
    let more = lengthOf(run.lines) - lengthOf(shortest)
    if (more <= room) {
      room -= more
      return run.lines
    }
    let lines = run.lines.slice(0, run.introLength)
    for (let line of run.lines.slice(run.introLength)) {
      if (line.length + 1 > room) break
      room -= line.length + 1
      lines.push(line)
    }
    return [...lines, GAP]
  })
  return kept.flat().join('\n').slice(0, REPLY_TEXT_LIMIT)
}
