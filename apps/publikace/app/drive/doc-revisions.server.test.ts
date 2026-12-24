import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { DocCheckTarget } from '../data/articles.server.ts'
import { testRowId } from '../test-row-id.ts'
import type { FilePlace } from './artwork-files.server.ts'
import type { DocChange, MarkedContent } from './doc-changes.server.ts'
import { checkAllDocRevisions, checkDocRevisions } from './doc-revisions.server.ts'

const BASELINE = Temporal.Instant.from('2026-11-21T09:07:00Z')
const TARGET: DocCheckTarget = {
  articleId: testRowId(7),
  baseline: BASELINE,
  checkedAt: BASELINE,
  contentHash: 'as-marked',
  docId: 'd-7',
  markedAt: Temporal.Instant.from('2026-11-21T09:12:00Z'),
  revisedAt: null,
}

function at(iso: string): Temporal.Instant {
  return Temporal.Instant.from(iso)
}

function deps(place: FilePlace, change: DocChange) {
  let recorded: unknown[] = []
  let compared: MarkedContent[] = []
  return {
    compared,
    deps: {
      articles: {
        async recordDocCheck(...args: unknown[]) {
          recorded.push(args)
        },
      },
      docChanges: {
        async changeSince(version: MarkedContent) {
          compared.push(version)
          return change
        },
      },
      files: {
        async placeOf() {
          return place
        },
      },
    },
    recorded,
  }
}

function changed(iso: string): DocChange {
  return { at: at(iso), kind: 'changed' }
}

const SAME: DocChange = { kind: 'same', revisionId: 'revision-2' }
const UNAVAILABLE: DocChange = { kind: 'unavailable' }

describe('checkDocRevisions', () => {
  it('compares nothing while modifiedTime is no later than the last check', async () => {
    let probe = deps({ kind: 'here', modifiedAt: BASELINE, parents: [] }, UNAVAILABLE)
    assert.equal(await checkDocRevisions(probe.deps, TARGET), 'unchanged')
    assert.deepEqual(probe.compared, [])
    assert.deepEqual(probe.recorded, [])
  })

  it('records the revision that changed the text, and the modifiedTime it examined', async () => {
    let modifiedAt = at('2026-11-22T07:30:00Z')
    let probe = deps({ kind: 'here', modifiedAt, parents: [] }, changed('2026-11-22T07:12:00Z'))
    let revisedAt = at('2026-11-22T07:12:00Z')
    assert.deepEqual(await checkDocRevisions(probe.deps, TARGET), { revisedAt })
    assert.deepEqual(probe.compared, [
      { baseline: BASELINE, contentHash: 'as-marked', docId: 'd-7' },
    ])
    assert.deepEqual(probe.recorded, [
      [testRowId(7), TARGET.markedAt, { checkedAt: modifiedAt, revisedAt }],
    ])
  })

  it('records a check that found the text as it was, so that it is not compared again', async () => {
    let modifiedAt = at('2026-11-22T07:30:00Z')
    let probe = deps({ kind: 'here', modifiedAt, parents: [] }, SAME)
    assert.deepEqual(await checkDocRevisions(probe.deps, TARGET), { revisedAt: null })
    assert.deepEqual(probe.recorded, [
      [testRowId(7), TARGET.markedAt, { checkedAt: modifiedAt, revisedAt: null }],
    ])
  })

  it('asks only for the day of a text already found edited', async () => {
    let modifiedAt = at('2026-11-23T07:30:00Z')
    let probe = deps({ kind: 'here', modifiedAt, parents: [] }, changed('2026-11-23T07:12:00Z'))
    await checkDocRevisions(probe.deps, { ...TARGET, revisedAt: at('2026-11-22T07:12:00Z') })
    assert.deepEqual(
      probe.compared.map((version) => version.contentHash),
      [null],
    )
  })

  it('records nothing when Google does not answer in full or the Doc is gone', async () => {
    let modifiedAt = at('2026-11-22T07:30:00Z')
    for (let place of [
      { kind: 'here', modifiedAt, parents: [] },
      { kind: 'here', modifiedAt: null, parents: [] },
      { kind: 'gone' },
      { kind: 'unavailable' },
    ] satisfies FilePlace[]) {
      let probe = deps(place, UNAVAILABLE)
      assert.equal(await checkDocRevisions(probe.deps, TARGET), 'unavailable')
      assert.deepEqual(probe.recorded, [])
    }
  })

  it('records nothing of an edit Drive gives no day for yet, so the next check asks again', async () => {
    let modifiedAt = at('2026-11-22T07:30:00Z')
    let probe = deps({ kind: 'here', modifiedAt, parents: [] }, { kind: 'undated' })
    assert.equal(await checkDocRevisions(probe.deps, TARGET), 'unavailable')
    assert.deepEqual(probe.recorded, [])
  })
})

describe('checkAllDocRevisions', () => {
  let place: FilePlace = { kind: 'here', modifiedAt: at('2026-11-23T07:30:00Z'), parents: [] }
  let edited = changed('2026-11-23T07:12:00Z')

  it('tells an article that turns Upraveno po schválení now', async () => {
    assert.deepEqual(await checkAllDocRevisions(deps(place, edited).deps, [TARGET]), {
      moved: [],
      revised: [testRowId(7)],
    })
  })

  it('tells one already revised whose newest revision moved later, and not one that stayed', async () => {
    let earlier = { ...TARGET, articleId: testRowId(8), revisedAt: at('2026-11-22T07:12:00Z') }
    let same = { ...TARGET, articleId: testRowId(9), revisedAt: at('2026-11-23T07:12:00Z') }
    assert.deepEqual(await checkAllDocRevisions(deps(place, edited).deps, [earlier, same]), {
      moved: [testRowId(8)],
      revised: [],
    })
  })

  it('tells nothing when Google does not answer or the text is as it was', async () => {
    for (let change of [UNAVAILABLE, SAME]) {
      assert.deepEqual(await checkAllDocRevisions(deps(place, change).deps, [TARGET]), {
        moved: [],
        revised: [],
      })
    }
  })
})
