import type {
  ArticleCopy,
  GroupCopy,
  IssueReport,
  WantedArticle,
  WantedGroup,
  WantedIssue,
} from '../data/print-handoff.server.ts'
import { sheetTag } from '../domain/print-handoff.ts'
import {
  type HeldText,
  PRINT_SHEET_NAME,
  type PrintedHolder,
  printRows,
  textNote,
} from '../domain/print-sheet.ts'
import type { PrintDrive } from '../drive/print-drive.server.ts'
import type { PrintFile, PrintFiles } from '../drive/print-files.server.ts'
import { syncArtworks } from './print-artworks.server.ts'
import { attempt } from './attempt.ts'
import { syncText } from './print-text.server.ts'

export type IssueFilled = {
  failures: string[]
  /** `null` when the print folder is gone: nothing was done and nothing changes. */
  report: IssueReport | null
}

/** When each file changed, for the _Podklady_ sheet. */
type Times = Map<string, Temporal.Instant>

/** A folder with what it holds. `isKept` is false for another than the recorded one. */
type Folder = { children: PrintFile[]; id: string; isKept: boolean }

type Holder = Pick<WantedArticle, 'artworks' | 'folderTag' | 'name' | 'withdrawnTags'> & {
  copy: GroupCopy | null
}

/**
 * The folder of an article or a group inside the print folder: the recorded one while it exists,
 * wherever somebody moved it, or else the one with its tag, or a new one. It follows the holder's
 * name.
 */
async function ensureFolder(
  files: PrintFiles,
  { copy, folderTag, name }: Holder,
  { children, id: parentId }: { children: readonly PrintFile[]; id: string },
): Promise<Folder> {
  let recorded: PrintFile | null = null
  if (copy !== null) {
    recorded =
      children.find((file) => file.id === copy.folderId) ?? (await files.fileOf(copy.folderId))
    if (recorded?.isBinned) recorded = null
  }
  let folder = recorded ?? children.find((file) => file.tag === folderTag)
  if (folder === undefined) {
    folder = await files.createFolder({ name, parentId, tag: folderTag })
    return { children: [], id: folder.id, isKept: false }
  }
  if (folder.name !== name) await files.change(folder.id, { name })
  return {
    children: await files.childrenOf(folder.id),
    id: folder.id,
    isKept: folder === recorded,
  }
}

function heldText(copy: ArticleCopy, approved: WantedArticle['text']): HeldText {
  if (copy.textFileId === null) return 'none'
  return copy.textFinalVersionId === approved?.finalVersionId ? 'last' : 'older'
}

/** The rows' source for one article or group. */
function printed(
  { artworks, name }: Pick<Holder, 'artworks' | 'name'>,
  copy: GroupCopy,
  { note, textFileId, times }: { note: string; textFileId: string | null; times: Times },
): PrintedHolder {
  return {
    artworks: artworks.flatMap(({ artworkId, author, source }) => {
      let copied = copy.artworks.find((each) => each.artworkId === artworkId)
      if (copied === undefined) return []
      let { fileId, name: fileName } = copied
      return [{ author, changedAt: times.get(fileId) ?? null, fileId, name: fileName, source }]
    }),
    name,
    note,
    text:
      textFileId === null ? null : { changedAt: times.get(textFileId) ?? null, fileId: textFileId },
  }
}

/**
 * Brings one issue's print folder in line with what belongs there and rewrites its _Podklady_ sheet.
 * A print folder that is gone is never made again: the issue detail says it is missing.
 *
 * An article or a group that fails keeps what the last run recorded, and the others go on. Once
 * `hasTime` says no, nothing more is started. The sheet is then written all the same, from what
 * stands in the folder.
 */
export async function fillIssue(
  { docChanges, files, sheets }: PrintDrive,
  issue: WantedIssue,
  { hasTime, startedAt }: { hasTime: () => boolean; startedAt: Temporal.Instant },
): Promise<IssueFilled> {
  let failures: string[] = []
  let printFolder = await files.fileOf(issue.printFolderId)
  if (printFolder === null || printFolder.isBinned) {
    return { failures: [`issue ${issue.issueId}: the print folder is missing`], report: null }
  }
  let parent = { children: await files.childrenOf(printFolder.id), id: printFolder.id }
  let isReached = true
  let times: Times = new Map()
  let revisions: IssueReport['revisions'] = []

  /**
   * Bins what an article or a group that holds nothing any more has in the print folder, a picture
   * somebody moved out of its folder too.
   */
  async function clear({ copy, folderTag }: Holder): Promise<null> {
    let left = parent.children.filter((file) => file.tag === folderTag).map((file) => file.id)
    if (copy !== null) left.push(...copy.artworks.map((artwork) => artwork.fileId), copy.folderId)
    for (let fileId of new Set(left)) await files.bin(fileId)
    return null
  }

  /**
   * The recorded pictures that still count. Those deleted with their folder are copied anew into the
   * new one, and one moved out of it before stays where it is.
   */
  async function recordedArtworks(
    copy: GroupCopy | null,
    folder: Folder,
  ): Promise<GroupCopy['artworks']> {
    if (copy === null || folder.isKept) return copy?.artworks ?? []
    let standing: GroupCopy['artworks'] = []
    for (let artwork of copy.artworks) {
      let file = await files.fileOf(artwork.fileId)
      if (file === null || file.isBinned) continue
      times.set(file.id, file.changedAt)
      standing.push(artwork)
    }
    return standing
  }

  async function open(holder: Holder): Promise<Folder> {
    let folder = await ensureFolder(files, holder, parent)
    for (let file of folder.children) times.set(file.id, file.changedAt)
    return folder
  }

  async function copyArtworks(
    { artworks, copy, withdrawnTags }: Holder,
    folder: Folder,
  ): Promise<GroupCopy> {
    let result = await syncArtworks(files, {
      children: folder.children,
      folderId: folder.id,
      hasTime,
      lastImageNumber: copy?.lastImageNumber ?? 0,
      recorded: await recordedArtworks(copy, folder),
      wanted: artworks,
      withdrawnTags,
    })
    for (let file of result.files) times.set(file.id, file.changedAt)
    failures.push(...result.failures)
    if (!result.isReached) isReached = false
    return {
      artworks: result.artworks,
      folderId: folder.id,
      lastImageNumber: result.lastImageNumber,
    }
  }

  async function syncArticle(article: WantedArticle): Promise<ArticleCopy | null> {
    if (article.artworks.length === 0 && article.text === null) return clear(article)
    let folder = await open(article)
    let text = {
      isTextChanged: article.copy?.isTextChanged ?? false,
      textFileId: article.copy?.textFileId ?? null,
      textFinalVersionId: article.copy?.textFinalVersionId ?? null,
    }
    await attempt(failures, `text of article ${article.articleId}`, async () => {
      let result = await syncText(
        { docChanges, files },
        {
          article,
          children: folder.children,
          folderId: folder.id,
          lastFullRunAt: issue.filledAt,
          startedAt,
        },
      )
      failures.push(...result.failures)
      if (result.revised !== null) revisions.push(result.revised)
      if (result.file !== null) times.set(result.file.id, result.file.changedAt)
      text = {
        isTextChanged: result.isTextChanged,
        textFileId: result.file?.id ?? null,
        textFinalVersionId: result.finalVersionId,
      }
    })
    return { ...(await copyArtworks(article, folder)), ...text }
  }

  async function syncGroup(group: WantedGroup): Promise<GroupCopy | null> {
    if (group.artworks.length === 0) return clear(group)
    return copyArtworks(group, await open(group))
  }

  let articles = new Map<string, ArticleCopy | null>()
  for (let article of issue.articles) {
    if (!hasTime()) {
      isReached = false
      break
    }
    await attempt(failures, `article ${article.articleId}`, async () => {
      articles.set(article.articleId, await syncArticle(article))
    })
  }
  let groups = new Map<string, GroupCopy | null>()
  for (let group of issue.groups) {
    if (!hasTime()) {
      isReached = false
      break
    }
    await attempt(failures, `group ${group.groupId}`, async () => {
      groups.set(group.groupId, await syncGroup(group))
    })
  }

  /** The copy after this run, or the recorded one of what it did not reach. */
  function articleRow(article: WantedArticle): PrintedHolder[] {
    let done = articles.get(article.articleId)
    let copy = done === undefined ? article.copy : done
    if (copy === null) return []
    let { isTextChanged: isChanged, textFileId } = copy
    let note = textNote({ held: heldText(copy, article.text), isChanged })
    return [printed(article, copy, { note, textFileId, times })]
  }
  function groupRow(group: WantedGroup): PrintedHolder[] {
    let done = groups.get(group.groupId)
    let copy = done === undefined ? group.copy : done
    if (copy === null) return []
    return [printed(group, copy, { note: group.note, textFileId: null, times })]
  }

  let sheetId = issue.sheetId
  await attempt(failures, `the sheet of issue ${issue.issueId}`, async () => {
    sheetId = await ensureSheet(files, issue, parent)
    await sheets.write(
      sheetId,
      printRows([...issue.articles.flatMap(articleRow), ...issue.groups.flatMap(groupRow)]),
    )
  })

  return {
    failures,
    report: {
      articles: [...articles].map(([articleId, copy]) => ({ articleId, copy })),
      groups: [...groups].map(([groupId, copy]) => ({ copy, groupId })),
      isComplete: isReached && failures.length === 0,
      issueId: issue.issueId,
      revisions,
      sheetId,
    },
  }
}

/** The recorded sheet while it exists, or else the one with the issue's tag, or a new one. */
async function ensureSheet(
  files: PrintFiles,
  { issueId, sheetId }: WantedIssue,
  { children, id: parentId }: { children: readonly PrintFile[]; id: string },
): Promise<string> {
  if (sheetId !== null) {
    let recorded = children.find((file) => file.id === sheetId) ?? (await files.fileOf(sheetId))
    if (recorded !== null && !recorded.isBinned) return recorded.id
  }
  let tag = sheetTag(issueId)
  let found = children.find((file) => file.tag === tag)
  if (found !== undefined) return found.id
  return (await files.createSheet({ name: PRINT_SHEET_NAME, parentId, tag })).id
}
