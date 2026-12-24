import type { ArticleCopy, WantedArticle } from '../data/print-handoff.server.ts'
import { artworkCopyTag, isArtworkCopyTag } from '../domain/print-handoff.ts'
import { lastPrintNumber, printName, printNumberOf } from '../domain/print-numbers.ts'
import type { PrintFile, PrintFiles } from '../drive/print-files.server.ts'
import { attempt } from './print-attempt.ts'

/** How many copies Drive makes at once. */
const COPIES_AT_ONCE = 3

export type ArtworksResult = {
  artworks: ArticleCopy['artworks']
  /** The files a run copied or found, for when each reached the folder. */
  files: PrintFile[]
  failures: string[]
  /** Whether the run got to every artwork. */
  isReached: boolean
  lastImageNumber: number
}

/**
 * Brings the copies of the artworks with consent in the folder of an article or a group in line with
 * what belongs there. `recorded` is what the last run left, `children` what stands in the folder.
 *
 * A copy whose artwork lost its consent goes to the bin, one no run wrote down too. A copy of another
 * holder's artwork stays where a person moved it. A wanted artwork
 * gets the copy that carries its tag, or else a new one, made by Drive alone. A copy somebody deleted
 * by hand stays recorded and is not made again. One artwork that fails holds up no other.
 */
export async function syncArtworks(
  files: PrintFiles,
  {
    children,
    folderId,
    hasTime,
    lastImageNumber,
    recorded,
    wanted,
    withdrawnTags,
  }: {
    children: readonly PrintFile[]
    folderId: string
    hasTime(): boolean
    lastImageNumber: number
    recorded: ArticleCopy['artworks']
    wanted: WantedArticle['artworks']
    withdrawnTags: WantedArticle['withdrawnTags']
  },
): Promise<ArtworksResult> {
  let failures: string[] = []
  let made: PrintFile[] = []
  let copies = new Map<string, ArticleCopy['artworks'][number]>()
  let wantedIds = new Set(wanted.map((artwork) => artwork.artworkId))
  let tagged = children.filter((file) => isArtworkCopyTag(file.tag))

  for (let copy of recorded) {
    let isKept =
      wantedIds.has(copy.artworkId) ||
      !(await attempt(failures, `artwork ${copy.artworkId}`, () => files.bin(copy.fileId)))
    if (isKept) copies.set(copy.artworkId, copy)
  }
  let recordedFiles = new Set(recorded.map((copy) => copy.fileId))
  for (let file of tagged) {
    if (!withdrawnTags.includes(file.tag ?? '') || recordedFiles.has(file.id)) continue
    await attempt(failures, `copy ${file.id}`, () => files.bin(file.id))
  }

  /* Two runs never share a number even when the first died before it wrote its copies down. */
  let last = lastPrintNumber(
    lastImageNumber,
    tagged.map((file) => file.name),
  )
  let missing: { artwork: WantedArticle['artworks'][number]; number: number }[] = []
  let next = last
  for (let artwork of wanted) {
    if (copies.has(artwork.artworkId)) continue
    let found = tagged.find((file) => file.tag === artworkCopyTag(artwork.artworkId))
    if (found === undefined) missing.push({ artwork, number: ++next })
    else {
      copies.set(artwork.artworkId, {
        artworkId: artwork.artworkId,
        fileId: found.id,
        name: found.name,
      })
    }
  }

  let started = 0
  while (started < missing.length && hasTime()) {
    let batch = missing.slice(started, started + COPIES_AT_ONCE)
    started += batch.length
    await Promise.all(
      batch.map(async ({ artwork, number }) => {
        let outcome = await files.copy(artwork.fileId, {
          name: printName(number, artwork.storedName),
          parentId: folderId,
          tag: artwork.copyTag,
        })
        if (outcome.kind !== 'done') {
          failures.push(`artwork ${artwork.artworkId}: ${outcome.error}`)
          /* The copy may stand under its number and be moved away before the next run looks. */
          if (outcome.kind === 'unknown') last = Math.max(last, number)
          return
        }
        let { file } = outcome
        made.push(file)
        last = Math.max(last, printNumberOf(file.name))
        copies.set(artwork.artworkId, {
          artworkId: artwork.artworkId,
          fileId: file.id,
          name: file.name,
        })
      }),
    )
  }

  let order = wanted.map((artwork) => artwork.artworkId)
  let place = (copy: ArticleCopy['artworks'][number]) => {
    let index = order.indexOf(copy.artworkId)
    return index === -1 ? order.length : index
  }
  return {
    artworks: [...copies.values()].sort((one, other) => place(one) - place(other)),
    failures,
    files: made,
    isReached: started >= missing.length,
    lastImageNumber: last,
  }
}
