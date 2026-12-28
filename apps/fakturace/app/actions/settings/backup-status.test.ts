import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { BackupStatus } from './backup-status.ts'
import { backupIsAlarming, backupSentence, backupTag } from './backup-status.ts'

/**
 * The readout that has to be right precisely when nobody is looking at it.
 *
 * The backup runs unattended, so the only thing standing between "it stopped three weeks
 * ago" and finding out on the day it is needed is this handful of branches. They are
 * asserted here rather than through a rendered page because the page can only reach one of
 * them: what matters is the boundary, and a boundary is not visible in HTML.
 */

function landed(overrides: Partial<Extract<BackupStatus, { kind: 'latest' }>> = {}): BackupStatus {
  return {
    hours: 3,
    kind: 'latest',
    name: 'billing-2026-08-10.sqlite',
    on: '2026-08-10T02:40:00Z',
    sizeBytes: 4_400_000,
    ...overrides,
  }
}

describe('whether a backup is bad news', () => {
  it('is calm about one that landed recently', () => {
    assert.equal(backupIsAlarming(landed()), false)
    assert.equal(backupTag(landed()), 'Záloha v pořádku')
  })

  /* Two days is the line: at 47 hours a nightly run has simply not come round yet, at 48 it
     has missed one. */
  it('turns at two days, not before', () => {
    assert.equal(backupIsAlarming(landed({ hours: 47 })), false)
    assert.equal(backupIsAlarming(landed({ hours: 48 })), true)
    assert.match(backupSentence(landed({ hours: 48 })), /Starší než dva dny/)
  })

  /*
   * A timestamp in the future is somebody's clock being wrong, not a backup that has not
   * happened — so it reads as fresh. Alarming on it would cry wolf about the one thing this
   * readout exists to be believed about.
   */
  it('treats a future timestamp as fresh rather than as an alarm', () => {
    assert.equal(backupIsAlarming(landed({ hours: -5 })), false)
  })

  /*
   * Three states, and the third is not the second: a service that could not be asked says
   * nothing about whether a backup exists, while an empty archive is a settled answer.
   * Both are alarming, and they must not say the same thing.
   */
  it('keeps an unreachable service apart from an empty archive', () => {
    let unknown: BackupStatus = { kind: 'unknown', message: 'Disk neodpověděl.' }
    let none: BackupStatus = { kind: 'none' }

    assert.equal(backupIsAlarming(unknown), true)
    assert.equal(backupIsAlarming(none), true)

    assert.notEqual(backupTag(unknown), backupTag(none))
    assert.match(backupSentence(unknown), /Disk neodpověděl\./)
    assert.match(backupSentence(none), /Zatím nebyla pořízena žádná záloha/)
  })

  /* An unknown `hours` is a timestamp that could not be read, which is not evidence of a
     missing backup either. */
  it('does not invent an alarm from an unreadable timestamp', () => {
    assert.equal(backupIsAlarming(landed({ hours: null })), false)
  })
})

describe('the size beside it', () => {
  /* One decimal is as much as anybody reads off a backup size, and the unit crosses at a
     megabyte so a small database does not read as "0,1 MB". */
  it('crosses from kB to MB at a megabyte', () => {
    assert.match(backupSentence(landed({ sizeBytes: 1024 * 1024 })), /1 MB/)
    assert.match(backupSentence(landed({ sizeBytes: 1024 * 1024 - 1 })), /kB/)
  })

  /* Czech decimals use a comma; `toLocaleString('cs-CZ')` is what puts it there. */
  it('writes the decimal the Czech way', () => {
    assert.match(backupSentence(landed({ sizeBytes: 4_400_000 })), /4,2 MB/)
  })

  /* Never "0 kB": a file that exists has a size, and rounding one to nothing would read as
     an empty archive — the state this readout keeps separate on purpose. */
  it('never rounds a file that exists down to nothing', () => {
    assert.match(backupSentence(landed({ sizeBytes: 12 })), /1 kB/)
  })
})
