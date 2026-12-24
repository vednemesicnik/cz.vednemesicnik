import type { WantedArticle } from '../data/print-handoff.server.ts'
import { textCopyVersion, textDraftTag, textWaitingTag } from '../domain/print-handoff.ts'
import type { PrintDrive } from '../drive/print-drive.server.ts'
import type { PrintFile, PrintFiles } from '../drive/print-files.server.ts'
import { attempt } from './attempt.ts'
import { approvedCopy, isListedBy, orBinned } from './print-text-copy.server.ts'

export type TextResult = {
  failures: string[]
  /** The text the designer has, or `null` while there is none. */
  file: PrintFile | null
  finalVersionId: string | null
  /** A new approval is awaited: the Doc changed after the last one. */
  isTextChanged: boolean
  /**
   * The edit this run found by comparing, which the article's marking does not know of yet. `null`
   * also for one Drive gives no time for, which a later run finds with it.
   */
  revised: { at: Temporal.Instant; finalVersionId: string } | null
}

type Held = Pick<TextResult, 'file' | 'finalVersionId'>

/**
 * The text an article's folder holds: the recorded one while it exists, wherever somebody moved it,
 * or else one a run that died before it wrote it down left there. The tag says which version it is.
 */
async function heldText(
  files: PrintFiles,
  { articleId, copy, text }: WantedArticle,
  children: readonly PrintFile[],
): Promise<Held> {
  let texts = children.filter((file) => textCopyVersion(file.tag, articleId) !== null)
  let recorded: PrintFile | null = null
  if (copy !== null && copy.textFileId !== null) {
    let { textFileId } = copy
    recorded = children.find((file) => file.id === textFileId) ?? (await files.fileOf(textFileId))
    if (recorded?.isBinned) recorded = null
  }
  let file = recorded ?? texts.find((each) => each.tag === text?.copyTag) ?? texts[0] ?? null
  return {
    file,
    finalVersionId:
      file === null
        ? null
        : (textCopyVersion(file.tag, articleId) ??
          (file === recorded ? (copy?.textFinalVersionId ?? null) : null)),
  }
}

/**
 * Brings the text of an article in its folder inside the print folder in line with the newest final
 * version every author agreed to. Once its Doc changed after that version, or a newer one was
 * marked, the text stays as it is and a new approval is awaited.
 *
 * Drive copies the Doc without its comments and suggestions, under a tag of its own until the copy is
 * known to be the approved version (`approvedCopy`). Until then its name is that tag too, so nobody takes it
 * for the article's text while it stands in the folder. The first text is that copy. A new version
 * takes the place of the one the designer has, so that the link stays, and only for that does the copy
 * come through the process, as .docx.
 *
 * What fails throws, with the copy not yet used in the bin, and the next run finds by the tags how far
 * this one got.
 */
export async function syncText(
  { docChanges, files }: Pick<PrintDrive, 'docChanges' | 'files'>,
  {
    article,
    children,
    folderId,
    lastFullRunAt,
    startedAt,
  }: {
    article: WantedArticle
    children: readonly PrintFile[]
    folderId: string
    lastFullRunAt: Temporal.Instant | null
    startedAt: Temporal.Instant
  },
): Promise<TextResult> {
  let { articleId, docId, name, text } = article
  let failures: string[] = []
  let revised: TextResult['revised'] = null
  let unknown = [textDraftTag(articleId), textWaitingTag(articleId, '')]
  for (let draft of children.filter((file) => unknown.some((tag) => file.tag?.startsWith(tag)))) {
    await attempt(failures, `draft of article ${articleId}`, () => files.bin(draft.id))
  }

  async function settled(held: Held, isTextChanged: boolean): Promise<TextResult> {
    let file = held.file
    if (file !== null && file.name !== name) {
      let { id } = file
      await attempt(failures, `name of the text of article ${articleId}`, async () => {
        file = await files.change(id, { name })
      })
    }
    return { failures, file, finalVersionId: held.finalVersionId, isTextChanged, revised }
  }

  let held = await heldText(files, article, children)
  if (text === null) return settled(held, false)
  let { approvedAt, contentHash, finalVersionId, isKnownRevised, isStanding, revisedAfter } = text

  /* Only a copy seen to be the approved version gets this tag, whatever happened to the Doc since. */
  let found = children.find((file) => file.tag === text.copyTag)
  let isGiven = found !== undefined || held.finalVersionId === text.finalVersionId

  /**
   * Whether the Doc changed after the approved version. Drive's own time may be minutes late, so it
   * spares the comparison only where nothing new is given out on its word.
   */
  async function readSource(): Promise<{ isRevised: boolean; revisionId: string | null }> {
    let source = await files.fileOf(docId)
    if (source === null) throw new Error('the Doc is gone')
    if (!isStanding || isKnownRevised) return { isRevised: true, revisionId: null }
    let isMoved = Temporal.Instant.compare(source.modifiedAt, revisedAfter) > 0
    if (!isMoved && (isGiven || contentHash === null)) return { isRevised: false, revisionId: null }
    let change = await docChanges.changeSince({ baseline: revisedAfter, contentHash, docId })
    switch (change.kind) {
      case 'changed':
        revised = { at: change.at, finalVersionId }
        return { isRevised: true, revisionId: null }
      case 'same':
        return { isRevised: false, revisionId: change.revisionId }
      case 'unavailable':
        throw new Error('the Doc was not compared with the approved version')
      case 'undated': {
        /* An edit gets its time within minutes. A difference that an earlier run met too is Google
           describing the same Doc in another way, and nobody would learn of it from the sheet. What a run
           from before the approval recorded is about the version before this one. */
        let isLasting =
          article.copy?.isTextChanged === true &&
          lastFullRunAt !== null &&
          Temporal.Instant.compare(lastFullRunAt, approvedAt) >= 0 &&
          isListedBy(startedAt, lastFullRunAt)
        if (isLasting) throw new Error('the Doc differs and Drive lists no edit of it')
        return { isRevised: true, revisionId: null }
      }
    }
  }

  let approved = (file: PrintFile): Held => ({ file, finalVersionId: text.finalVersionId })

  /* One a run left beside the older text takes its place, and stays recorded when the Doc is not read. */
  if (found !== undefined && held.file !== null && held.finalVersionId !== text.finalVersionId) {
    await files.bin(held.file.id)
    let isTextChanged = article.copy?.isTextChanged ?? false
    await attempt(failures, `text of article ${articleId}`, async () => {
      isTextChanged = (await readSource()).isRevised
    })
    return settled(approved(found), isTextChanged)
  }

  let { isRevised, revisionId } = await readSource()
  if (isRevised) return settled(held, true)
  if (isGiven) return settled(held, false)

  let request = { article, failures, folderId, revisionId, startedAt, text }
  let draft = await approvedCopy({ docChanges, files }, request)
  if (draft === null) return settled(held, false)
  let used = { articleId, copy: draft, failures, files }
  if (held.file === null) {
    let first = await orBinned(used, () => files.change(draft.id, { name, tag: text.copyTag }))
    return settled(approved(first), false)
  }

  let docx = await orBinned(used, () => files.exportDocx(draft.id))
  if (docx !== null) {
    let replaced = await files.replaceDoc(held.file.id, docx, { name, tag: text.copyTag })
    if (replaced.kind === 'done') {
      await attempt(failures, `draft of article ${articleId}`, () => files.bin(draft.id))
      return settled(approved(replaced.file), false)
    }
    if (replaced.kind !== 'refused') {
      await orBinned(used, () => Promise.reject(new Error(replaced.error)))
    }
    console.warn(`[jobs] the text of article ${articleId} gets a new link: ${replaced.error}`)
  }
  let fresh = await orBinned(used, () => files.change(draft.id, { name, tag: text.copyTag }))
  await files.bin(held.file.id)
  return settled(approved(fresh), false)
}
