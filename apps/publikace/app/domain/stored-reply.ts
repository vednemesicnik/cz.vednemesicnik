import { markedRuns, type ReplyRun, replyRuns } from './reply-parts.ts'

/** More than any reply a person writes, and the most the queue will quote. */
export const REPLY_TEXT_LIMIT = 10_000

/** Stands for the quoted lines left out, marked as quoted itself. */
const GAP = '> …'

/** Stands for a middle left out, which may hold the person's words. */
const CUT = '\n…\n'

function lengthOf(lines: readonly string[]): number {
  return lines.reduce((sum, line) => sum + line.length + 1, 0)
}

/** The shortest a quoted run gets: who wrote it, and the gap. */
function shortestOf(run: ReplyRun): string[] {
  let shortest = [...run.lines.slice(0, run.introLength), GAP]
  return lengthOf(shortest) < lengthOf(run.lines) ? shortest : run.lines
}

/** At most one blank line between two others: blank lines are nobody's words. */
function withoutLongGaps(text: string): string {
  let lines = text.split(/\r?\n/)
  return lines
    .filter((line, index) => line.trim() !== '' || (lines[index - 1] ?? '').trim() !== '')
    .join('\n')
}

/** The beginning and the end of a text over the limit, with the gap between them in sight. */
function withoutMiddle(text: string): string {
  if (text.length <= REPLY_TEXT_LIMIT) return text
  let half = Math.floor((REPLY_TEXT_LIMIT - CUT.length) / 2)
  return text.slice(0, half) + CUT + text.slice(-half)
}

/**
 * The reply's text as the database keeps it. When it is over the limit, the quoted e-mail gives
 * way to what the person wrote: a request with twenty artworks alone can be longer than the limit,
 * and an objection under it would be cut off. A quote without a known introduction gives way too,
 * since the gap stays in sight. Whatever is still too long loses its middle, never its end alone:
 * the objection under a quote nobody could recognise is there.
 */
export function storedReplyText(text: string): string {
  if (text.length <= REPLY_TEXT_LIMIT) return text
  let dense = withoutLongGaps(text)
  if (dense.length <= REPLY_TEXT_LIMIT) return dense

  let runs = replyRuns(dense) ?? markedRuns(dense)
  let kept = runs.map((run) => (run.kind === 'own' ? run.lines : shortestOf(run)))
  let room = REPLY_TEXT_LIMIT - kept.reduce((sum, lines) => sum + lengthOf(lines), 0)
  /* The shortest first, so that a long request takes no room from a line quoted elsewhere. */
  let quoted = runs
    .map((run, index) => ({ index, run, length: lengthOf(run.lines) }))
    .filter(({ index, run }) => kept[index] !== run.lines)
    .sort((one, other) => one.length - other.length)
  for (let { index, length, run } of quoted) {
    let more = length - lengthOf(kept[index] ?? [])
    if (more <= room) {
      room -= more
      kept[index] = run.lines
      continue
    }
    let lines = run.lines.slice(0, run.introLength)
    for (let line of run.lines.slice(run.introLength)) {
      if (line.length + 1 > room) break
      room -= line.length + 1
      lines.push(line)
    }
    kept[index] = [...lines, GAP]
  }
  return withoutMiddle(kept.flat().join('\n'))
}
