import type { ArticleStore, DocCheckTarget } from '../data/articles.server.ts'
import type { ArtworkFiles } from './artwork-files.server.ts'
import type { DocChanges } from './doc-changes.server.ts'

/**
 * Whether the Doc of an approved article was edited after its PDF (cz.vednemesicnik.publikace#101, `01a`): once it moved
 * after the baseline, the Doc's `modifiedTime` just before the export, its content is compared with the
 * marked one (`DocChanges`). A fresh PDF is not compared with the stored one: Google's renderer
 * changes now and then, and every export then hashes differently. Comments, renames and sharing move
 * `modifiedTime` too, so it only says whether the comparison is worth asking for.
 *
 * The issue detail asks once it stands, from its page (`12q`), for every Doc it did not ask about
 * a few minutes ago (#1122). What Drive said is recorded on the marking, and a Drive that does not
 * answer records nothing: the page shows what was found before.
 */

export type DocRevisionsDeps = {
  articles: Pick<ArticleStore, 'recordDocCheck'>
  docChanges: Pick<DocChanges, 'changeSince'>
  files: Pick<ArtworkFiles, 'placeOf'>
  /** Told of every check that got its answer, so the detail can leave it out for a while. */
  asked?(target: DocCheckTarget): void
}

/**
 * What one check found: `unchanged` when the Doc did not move since the last check, else the
 * newest revision after the baseline when the text changed. `unavailable` recorded nothing, as an
 * edit Drive gives no day for yet: the next check asks again.
 */
export type DocCheck = { revisedAt: Temporal.Instant | null } | 'unavailable' | 'unchanged'

export async function checkDocRevisions(
  deps: DocRevisionsDeps,
  target: DocCheckTarget,
): Promise<DocCheck> {
  let place = await deps.files.placeOf(target.docId)
  /* A Doc that is gone has nothing newer to say; the PDF the authors agreed to stands. */
  if (place.kind !== 'here') return 'unavailable'
  let modifiedAt = place.modifiedAt
  if (modifiedAt === null) return 'unavailable'
  if (Temporal.Instant.compare(modifiedAt, target.checkedAt) <= 0) {
    deps.asked?.(target)
    return 'unchanged'
  }
  let change = await deps.docChanges.changeSince({
    baseline: target.baseline,
    /* A text already found edited stays so, and only the day of its last revision is asked for. */
    contentHash: target.revisedAt === null ? target.contentHash : null,
    docId: target.docId,
  })
  if (change.kind === 'unavailable' || change.kind === 'undated') return 'unavailable'
  let revisedAt = change.kind === 'changed' ? change.at : null
  await deps.articles.recordDocCheck(target.articleId, target.markedAt, {
    checkedAt: modifiedAt,
    revisedAt,
  })
  deps.asked?.(target)
  return { revisedAt }
}

/**
 * What a check of every target changed, by article: `revised` turned _Upraveno po schválení_
 * now, `moved` already was and found a newer revision, which changes only the day on its row.
 * An edit once found is kept, so nothing goes back to _Schváleno_.
 */
export type DocChecks = { moved: string[]; revised: string[] }

/**
 * Every target at once: one `files.get` each, the content only where the Doc moved, and the revisions
 * only where it differs or none was kept.
 */
export async function checkAllDocRevisions(
  deps: DocRevisionsDeps,
  targets: readonly DocCheckTarget[],
): Promise<DocChecks> {
  let checks = await Promise.all(targets.map((target) => checkDocRevisions(deps, target)))
  let found: DocChecks = { moved: [], revised: [] }
  targets.forEach((target, index) => {
    let check = checks[index]
    if (check === undefined || typeof check === 'string' || check.revisedAt === null) return
    if (target.revisedAt === null) found.revised.push(target.articleId)
    else if (Temporal.Instant.compare(check.revisedAt, target.revisedAt) > 0) {
      found.moved.push(target.articleId)
    }
  })
  return found
}
