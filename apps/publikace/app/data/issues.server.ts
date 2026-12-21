import type { Database } from 'remix/data-table'
import { and, eq, isNull, ne, notNull, sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { type FolderKind, type Issue, type IssueFolderKind, issueNameKey } from '../domain/issue.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import { ensureArticleLinkIn } from './links.server.ts'
import {
  articles,
  artworkGroups,
  issues,
  type IssuesRow,
  printHandoffs,
} from './schema.generated.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

/**
 * The issues in the app's database, the source of truth for them.
 *
 * A row is written before Drive is asked for anything, and each folder's ID the moment Drive
 * returns it, so a stop halfway leaves an issue that knows what it has.
 */

export type NewIssue = {
  at: Temporal.Instant
  name: string
  startedByEmail: string
  startedByName: string
}

export type InsertResult = { existingName: string; ok: false } | { issue: Issue; ok: true }

export type IssueStore = {
  /** Takes the marks of the folders the app reached again (`12j`). */
  clearMissing(id: string, kinds: readonly IssueFolderKind[]): Promise<void>
  /**
   * _Uzavřít vydání_ (`12g`): `false` when the issue was closed already or is not finished, so a
   * dialog drawn before somebody else's step changes nothing.
   */
  close(id: string, at: Temporal.Instant): Promise<boolean>
  /**
   * Marks the issue finished and gives it its link for new articles. Refused by the table while
   * a folder is still missing.
   */
  complete(id: string, when: Temporal.Instant): Promise<void>
  /**
   * A removed issue too: the link pages, the answers to a race and the record queue tell it from
   * one that never existed.
   */
  findById(id: string): Promise<Issue | null>
  /** Every issue not removed by its name, case and surrounding spaces aside. */
  findByName(name: string): Promise<Issue | null>
  /** The row first, before Drive. A name already in the app is refused, never overwritten. */
  insert(issue: NewIssue): Promise<InsertResult>
  /** Unfinished first, then active, then closed; newest first in each. Removed ones never. */
  list(): Promise<Issue[]>
  /**
   * _Odebrat vydání_ (`12w`): sets `removed_at` while the issue holds no article and no group. A
   * failed attempt waiting for the bin is neither, nor is a removed article; one still running
   * is, so a link's send that started before the removal stops it.
   */
  markRemoved(id: string, at: Temporal.Instant): Promise<MarkRemovedOutcome>
  /** Marks the folders found missing; a mark already there keeps its first time (`12j`). */
  markMissing(id: string, kinds: readonly IssueFolderKind[], at: Temporal.Instant): Promise<void>
  /**
   * The `_Podklady` sheet the print job reported for the issue, an app's own file in its print
   * folder (cz.vednemesicnik.publikace#110), or `null` when it reported none.
   */
  printSheetId(id: string): Promise<string | null>
  /** Only while Drive refused the issue folder itself, so nothing of the issue exists. */
  remove(id: string): Promise<void>
  /**
   * _Přejmenovat vydání_ (`12v`), the database after Drive: the new name only while the issue
   * still has the name the dialog showed, is neither closed nor removed, holds exactly the
   * articles and groups whose `_meta.json` Drive was given, and no attempt at another is running.
   * `metaFiles` are the files written anew for ones deleted for good, by article and group ID.
   */
  rename(input: {
    expected: { articles: readonly string[]; groups: readonly string[] }
    id: string
    metaFiles: { articles: ReadonlyMap<string, string>; groups: ReadonlyMap<string, string> }
    name: string
    shownName: string
  }): Promise<RenameOutcome>
  /**
   * _Znovu otevřít_ (`12h`): the same links and jobs work again, because they read the issue's
   * state and never their own copy of it. `false` when the issue was open already.
   */
  reopen(id: string): Promise<boolean>
  /** Stores the Evidence's ID once, as a folder's; one already stored is never replaced. */
  setEvidence(id: string, spreadsheetId: string): Promise<void>
  /** Stores a folder's ID once; a folder already stored is never replaced. */
  setFolder(id: string, kind: FolderKind, folderId: string): Promise<void>
  /** Keeps the folder of the issue's artwork groups; one already stored stays. */
  setGroupsFolder(id: string, folderId: string): Promise<void>
  /** Takes the removal back when Drive refused the bin after it (`12w`). */
  unmarkRemoved(id: string): Promise<void>
}

export type MarkRemovedOutcome = 'already-removed' | 'has-article' | 'has-group' | 'removed'

/**
 * `changed` is an article or a group that came or went, or an attempt at one still running;
 * `duplicate` a name another issue took meanwhile.
 */
export type RenameOutcome =
  | 'changed'
  | 'closed'
  | 'duplicate'
  | 'removed'
  | 'renamed'
  | 'renamed-meanwhile'

/** The column each folder's ID is in. */
const FOLDER_COLUMNS = {
  articles: 'articles_folder_id',
  issue: 'folder_id',
  print: 'print_folder_id',
} as const satisfies Record<FolderKind, keyof IssuesRow>

/** The column that says since when a folder is missing (`12j`). */
const MISSING_COLUMNS = {
  articles: 'articles_folder_missing_at',
  issue: 'folder_missing_at',
} as const satisfies Record<IssueFolderKind, keyof IssuesRow>

function toIssue(row: IssuesRow): Issue {
  return {
    closedAt: optionalInstant(row.closed_at),
    completedAt: optionalInstant(row.completed_at),
    evidenceSpreadsheetId: row.evidence_spreadsheet_id,
    folderIds: {
      articles: row.articles_folder_id,
      issue: row.folder_id,
      print: row.print_folder_id,
    },
    groupsFolderId: row.groups_folder_id,
    id: row.id,
    missing: {
      articles: optionalInstant(row.articles_folder_missing_at),
      issue: optionalInstant(row.folder_missing_at),
    },
    name: row.name,
    removedAt: optionalInstant(row.removed_at),
    startedAt: Temporal.Instant.from(row.started_at),
    startedByEmail: row.started_by_email,
    startedByName: row.started_by_name,
  }
}

/** Every row created, none still running, and the IDs exactly those expected. */
function isExactly(
  rows: readonly { created_at: string | null; id: string }[],
  expected: readonly string[],
): boolean {
  if (rows.some((row) => row.created_at === null)) return false
  let ids = rows.map((row) => row.id).sort()
  let wanted = [...expected].sort()
  return ids.length === wanted.length && ids.every((value, index) => value === wanted[index])
}

export function createIssueStore(database: Database): IssueStore {
  async function byKey(reader: Database, key: string): Promise<Issue | null> {
    let row = await reader.findOne(issues, { where: { name_key: key, removed_at: null } })
    return row === null ? null : toIssue(row)
  }

  return {
    async clearMissing(id, kinds) {
      for (let kind of kinds) {
        await oneAtATime(database, () =>
          database.updateMany(issues, { [MISSING_COLUMNS[kind]]: null }, { where: { id } }),
        )
      }
    },

    async close(id, at) {
      let result = await oneAtATime(database, () =>
        database.updateMany(
          issues,
          { closed_at: stamp(at) },
          { where: and(eq(issues.id, id), notNull(issues.completed_at), isNull(issues.closed_at)) },
        ),
      )
      return result.affectedRows === 1
    },

    /* The link for the newsroom comes into being in the same transaction, so a complete issue
       never stands without one (`12c`), whichever of creating and finishing completed it. */
    async complete(id, when) {
      await oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          await transaction.updateMany(
            issues,
            { completed_at: stamp(when) },
            { where: { completed_at: null, id } },
          )
          let issue = await transaction.find(issues, id)
          if (issue !== null && issue.completed_at !== null && issue.closed_at === null) {
            await ensureArticleLinkIn(transaction, id, when)
          }
        }),
      )
    },

    async findById(id) {
      let row = await database.find(issues, id)
      return row === null ? null : toIssue(row)
    },

    findByName(name) {
      return byKey(database, issueNameKey(name))
    },

    insert({ at, name, startedByEmail, startedByName }) {
      let key = issueNameKey(name)
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let existing = await byKey(transaction, key)
          if (existing !== null) return { existingName: existing.name, ok: false }

          let row = await transaction.create(
            issues,
            {
              id: newRowId(),
              name: name.normalize('NFC').trim(),
              name_key: key,
              started_at: stamp(at),
              started_by_email: startedByEmail,
              started_by_name: startedByName,
            },
            { returnRow: true },
          )
          return { issue: toIssue(row), ok: true }
        }),
      )
    },

    async list() {
      /* In SQL, because the builder orders by no expression. */
      let result = await database.exec(
        sql`SELECT * FROM issues
            WHERE removed_at IS NULL
            ORDER BY
              CASE
                WHEN closed_at IS NOT NULL THEN 2
                WHEN completed_at IS NULL THEN 0
                ELSE 1
              END,
              started_at DESC,
              id DESC`,
      )
      return readTableRows(issues, result).map(toIssue)
    },

    async markMissing(id, kinds, at) {
      for (let kind of kinds) {
        let column = MISSING_COLUMNS[kind]
        await oneAtATime(database, () =>
          database.updateMany(
            issues,
            { [column]: stamp(at) },
            { where: and(eq(issues.id, id), isNull(issues[column])) },
          ),
        )
      }
    },

    markRemoved(id, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let issue = await transaction.find(issues, id)
          if (issue === null || issue.removed_at !== null) return 'already-removed'
          let live = { cleanup_at: null, issue_id: id, removed_at: null }
          if ((await transaction.count(articles, { where: live })) > 0) return 'has-article'
          if ((await transaction.count(artworkGroups, { where: live })) > 0) return 'has-group'
          await transaction.update(issues, id, { removed_at: stamp(at) })
          return 'removed'
        }),
      )
    },

    async printSheetId(id) {
      let handoff = await database.find(printHandoffs, { issue_id: id })
      return handoff?.sheet_id ?? null
    },

    async remove(id) {
      await oneAtATime(database, () => database.delete(issues, id))
    },

    rename({ expected, id, metaFiles, name, shownName }) {
      let trimmed = name.normalize('NFC').trim()
      let key = issueNameKey(name)
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let current = await transaction.find(issues, id)
          if (current === null || current.removed_at !== null) return 'removed'
          if (current.name !== shownName) return 'renamed-meanwhile'
          if (current.closed_at !== null) return 'closed'

          /* What the rename wrote on Drive, and nothing else, so an article that came meanwhile
             never keeps the old name in its `_meta.json`. */
          let live = { cleanup_at: null, issue_id: id, removed_at: null }
          let articleRows = await transaction.findMany(articles, { where: live })
          let groupRows = await transaction.findMany(artworkGroups, { where: live })
          if (!isExactly(articleRows, expected.articles)) return 'changed'
          if (!isExactly(groupRows, expected.groups)) return 'changed'

          let taken = await transaction.count(issues, {
            where: and(eq(issues.name_key, key), isNull(issues.removed_at), ne(issues.id, id)),
          })
          if (taken > 0) return 'duplicate'

          await transaction.update(issues, id, { name: trimmed, name_key: key })
          for (let [articleId, fileId] of metaFiles.articles) {
            let where = { id: articleId }
            await transaction.updateMany(articles, { meta_file_id: fileId }, { where })
          }
          for (let [groupId, fileId] of metaFiles.groups) {
            let where = { id: groupId }
            await transaction.updateMany(artworkGroups, { meta_file_id: fileId }, { where })
          }
          return 'renamed'
        }),
      )
    },

    async reopen(id) {
      let result = await oneAtATime(database, () =>
        database.updateMany(
          issues,
          { closed_at: null },
          { where: and(eq(issues.id, id), notNull(issues.closed_at)) },
        ),
      )
      return result.affectedRows === 1
    },

    async setEvidence(id, spreadsheetId) {
      await oneAtATime(database, () =>
        database.updateMany(
          issues,
          { evidence_spreadsheet_id: spreadsheetId },
          { where: { evidence_spreadsheet_id: null, id } },
        ),
      )
    },

    async setGroupsFolder(id, folderId) {
      await oneAtATime(database, () =>
        database.updateMany(
          issues,
          { groups_folder_id: folderId },
          { where: { groups_folder_id: null, id } },
        ),
      )
    },

    async unmarkRemoved(id) {
      await oneAtATime(database, () =>
        database.updateMany(issues, { removed_at: null }, { where: { id } }),
      )
    },

    async setFolder(id, kind, folderId) {
      let column = FOLDER_COLUMNS[kind]
      await oneAtATime(database, () =>
        database.updateMany(
          issues,
          { [column]: folderId },
          { where: and(eq(issues.id, id), isNull(issues[column])) },
        ),
      )
    },
  }
}
