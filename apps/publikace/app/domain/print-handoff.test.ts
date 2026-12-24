import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { contentsText, lastFullUpdateText, printLine } from './print-handoff.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'

/* 13:00 in Prague. */
const TODAY = Temporal.Instant.from('2026-11-23T12:00:00Z')
/* 6:00 in Prague. */
const FILLED = Temporal.Instant.from('2026-11-23T05:00:00Z')
const NEXT = Temporal.Instant.from('2026-11-23T11:00:00Z')

function plain(text: string): string {
  return text.replaceAll(NBSP, ' ')
}

function lineText(line: ReturnType<typeof printLine>): string {
  return plain([...line.lead, ...(line.job === null ? [] : [line.job.text])].join(' · '))
}

describe('the contents of the print folder', () => {
  it('leaves out an empty kind and inflects each number on its own', () => {
    assert.equal(contentsText(1, 3), '1 text a 3 díla')
    assert.equal(contentsText(0, 3), '3 díla')
    assert.equal(contentsText(5, 0), '5 textů')
    assert.equal(contentsText(2, 1), '2 texty a 1 dílo')
    assert.equal(contentsText(21, 22), '21 textů a 22 děl')
    assert.equal(contentsText(0, 0), 'Zatím žádné texty ani díla')
  })

  it('says the last full run with the day, the date, or the date and year', () => {
    assert.equal(plain(lastFullUpdateText(FILLED, TODAY)), 'poslední úplná aktualizace dnes v 6:00')
    let earlier = Temporal.Instant.from('2026-11-13T21:00:00Z')
    assert.equal(
      plain(lastFullUpdateText(earlier, TODAY)),
      'poslední úplná aktualizace 13. 11. ve 22:00',
    )
    let lastYear = Temporal.Instant.from('2025-11-13T05:00:00Z')
    assert.equal(
      plain(lastFullUpdateText(lastYear, TODAY)),
      'poslední úplná aktualizace 13. 11. 2025 v 6:00',
    )
  })
})

describe('the line under Podklady pro tisk', () => {
  let summary = { artworks: 3, filledAt: FILLED, texts: 1 }

  it('ends with when the next run starts', () => {
    let line = printLine(summary, { kind: 'ok', lastStartedAt: FILLED, next: NEXT }, TODAY)
    assert.equal(
      lineText(line),
      '1 text a 3 díla · poslední úplná aktualizace dnes v 6:00 · další aktualizace ve 12:00',
    )
    assert.equal(line.job?.isLink, false)
  })

  it('says that the next run is tomorrow after the last one of the day', () => {
    let evening = Temporal.ZonedDateTime.from('2026-12-23T23:40[Europe/Prague]').toInstant()
    let midnight = Temporal.ZonedDateTime.from('2026-12-24T00:30[Europe/Prague]').toInstant()
    let state = { kind: 'ok', lastStartedAt: FILLED, next: midnight } as const
    assert.equal(
      printLine(summary, state, evening).job?.text.replaceAll(NBSP, ' '),
      'další aktualizace zítra v 0:30',
    )
  })

  it('ends after the time once the next run is due, or while a run is under way', () => {
    let passed = printLine(summary, { kind: 'ok', lastStartedAt: FILLED, next: null }, TODAY)
    assert.equal(lineText(passed), '1 text a 3 díla · poslední úplná aktualizace dnes v 6:00')
    let running = printLine(summary, { kind: 'running', startedAt: NEXT }, TODAY)
    assert.equal(running.job, null)
  })

  it('links to the job after a failed run, and when it stopped', () => {
    let failed = printLine(
      summary,
      { isUnreported: false, kind: 'failed', lastStartedAt: FILLED, next: NEXT },
      TODAY,
    )
    assert.equal(
      lineText(failed),
      '1 text a 3 díla · poslední úplná aktualizace dnes v 6:00 · při aktualizaci nastala chyba',
    )
    assert.equal(failed.job?.isLink, true)
    let stopped = printLine(summary, { kind: 'stopped', lastStartedAt: FILLED }, TODAY)
    assert.equal(
      lineText(stopped),
      '1 text a 3 díla · poslední úplná aktualizace dnes v 6:00 · plánované aktualizace neproběhly',
    )
  })

  it('has one sentence and no link before the job ever ran', () => {
    let line = printLine(null, { kind: 'never' }, TODAY)
    assert.equal(lineText(line), 'První úplná aktualizace zatím neproběhla.')
    assert.equal(line.job, null)
  })

  it('says the job has not been through the issue, dropping the full stop before its part', () => {
    let waiting = printLine(null, { kind: 'ok', lastStartedAt: FILLED, next: NEXT }, TODAY)
    assert.equal(
      lineText(waiting),
      'První úplná aktualizace zatím neproběhla · další aktualizace ve 12:00',
    )
    let alone = printLine(null, { kind: 'running', startedAt: NEXT }, TODAY)
    assert.equal(lineText(alone), 'První úplná aktualizace zatím neproběhla.')
  })

  it('breaks inside no part but the time’s, and there only before the day', () => {
    let line = printLine(summary, { kind: 'ok', lastStartedAt: FILLED, next: NEXT }, TODAY)
    let [contents, time] = line.lead
    for (let part of [contents, line.job?.text]) assert.ok(!part?.includes(' '), part)
    assert.deepEqual(time?.split(' ').map(plain), ['poslední úplná aktualizace', 'dnes v 6:00'])
  })
})
