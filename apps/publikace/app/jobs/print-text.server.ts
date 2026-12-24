import type { WantedArticle } from '../data/print-handoff.server.ts'
import { textCopyVersion, textDraftTag } from '../domain/print-handoff.ts'
import type { PrintDrive } from '../drive/print-drive.server.ts'
import type { PrintFile, PrintFiles } from '../drive/print-files.server.ts'
import { attempt } from './attempt.ts'

export type TextResult = {
  failures: string[]
  /** The text the designer has, or `null` while there is none. */
  file: PrintFile | null
  finalVersionId: string | null
  /** A new approval is awaited: the Doc changed after the last one. */
  isTextChanged: boolean
  /** The edit this run found by comparing, which the article's marking does not know of yet. */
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
 * Drive copies the Doc without its comments and suggestions, under a tag of its own until the Doc is
 * seen not to have changed meanwhile. Until then the copy's name is that tag too, so nobody takes it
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
  }: { article: WantedArticle; children: readonly PrintFile[]; folderId: string },
): Promise<TextResult> {
  let { articleId, docId, name, text } = article
  let failures: string[] = []
  let revised: TextResult['revised'] = null
  let draftTag = textDraftTag(articleId)
  for (let draft of children.filter((file) => file.tag === draftTag)) {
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
  let { contentHash, finalVersionId, isKnownRevised, isStanding, revisedAfter } = text

  /** The Doc, and whether it changed after the approved version. */
  async function readSource(): Promise<{ isRevised: boolean; source: PrintFile }> {
    let source = await files.fileOf(docId)
    if (source === null) throw new Error('the Doc is gone')
    if (!isStanding || isKnownRevised) return { isRevised: true, source }
    if (Temporal.Instant.compare(source.modifiedAt, revisedAfter) <= 0) {
      return { isRevised: false, source }
    }
    let change = await docChanges.changeSince({ baseline: revisedAfter, contentHash, docId })
    if (change.kind === 'unavailable') {
      throw new Error('the Doc was not compared with the approved version')
    }
    if (change.kind === 'changed') revised = { at: change.at, finalVersionId }
    return { isRevised: change.kind === 'changed', source }
  }

  let approved = (file: PrintFile): Held => ({ file, finalVersionId: text.finalVersionId })

  /* Only a copy seen to be the approved version gets this tag, so one a run left beside the older text
     takes its place whatever happened to the Doc since, and stays recorded when the Doc is not read. */
  let found = children.find((file) => file.tag === text.copyTag)
  if (found !== undefined && held.file !== null && held.finalVersionId !== text.finalVersionId) {
    await files.bin(held.file.id)
    let isTextChanged = article.copy?.isTextChanged ?? false
    await attempt(failures, `text of article ${articleId}`, async () => {
      isTextChanged = (await readSource()).isRevised
    })
    return settled(approved(found), isTextChanged)
  }

  let { isRevised, source } = await readSource()
  if (isRevised) return settled(held, true)
  if (held.finalVersionId === text.finalVersionId) return settled(held, false)

  let copied = await files.copy(docId, { name: draftTag, parentId: folderId, tag: draftTag })
  if (copied.kind !== 'done') throw new Error(copied.error)
  let draft = copied.file
  /** What `work` comes to; when it fails, the draft does not stay beside the designer's text. */
  async function orBinned<Result>(work: Promise<Result>): Promise<Result> {
    try {
      return await work
    } catch (error) {
      await attempt(failures, `draft of article ${articleId}`, () => files.bin(draft.id))
      throw error
    }
  }

  let after = await orBinned(files.fileOf(docId))
  if (after === null || !after.modifiedAt.equals(source.modifiedAt)) {
    console.warn(`[jobs] the Doc of article ${articleId} changed while it was being copied`)
    await files.bin(draft.id)
    return settled(held, false)
  }
  if (held.file === null) {
    let first = await orBinned(files.change(draft.id, { name, tag: text.copyTag }))
    return settled(approved(first), false)
  }

  let docx = await orBinned(files.exportDocx(draft.id))
  if (docx !== null) {
    let replaced = await files.replaceDoc(held.file.id, docx, { name, tag: text.copyTag })
    if (replaced.kind === 'done') {
      await attempt(failures, `draft of article ${articleId}`, () => files.bin(draft.id))
      return settled(approved(replaced.file), false)
    }
    if (replaced.kind !== 'refused') await orBinned(Promise.reject(new Error(replaced.error)))
    console.warn(`[jobs] the text of article ${articleId} gets a new link: ${replaced.error}`)
  }
  let fresh = await orBinned(files.change(draft.id, { name, tag: text.copyTag }))
  await files.bin(held.file.id)
  return settled(approved(fresh), false)
}
