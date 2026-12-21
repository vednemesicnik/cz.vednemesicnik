import type { Database, DataManipulationResult } from 'remix/data-table'
import { and, eq, isNull, ne, notNull, or, sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readRow, readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { ArticleFolderKind } from '../domain/article-folders.ts'
import type { Link } from '../domain/link.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import type { MissingFolders } from './articles.server.ts'
import { insertLink, toLink } from './links.server.ts'
import {
  artworkBatches,
  artworkGroups,
  type ArtworkGroupsRow,
  artworks,
  issues,
  links,
} from './schema.generated.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

/**
 * Artwork groups in the app's database (cz.vednemesicnik.publikace#133, `12e`), and the attempts that create them.
 *
 * As with an article, an attempt is written before Drive is asked for anything and keeps each
 * file's ID the moment Drive returns it, so a failed one knows what to put in the bin (`11c`).
 * Only a committed row is a group, and it gets its link for uploads in the same transaction.
 */

export type GroupDriveFileKind = 'artworks-folder' | 'folder' | 'licences-folder' | 'meta'

export type GroupRow = {
  artworksFolderId: string | null
  cleanupAt: Temporal.Instant | null
  createdAt: Temporal.Instant | null
  folderId: string | null
  formKey: string
  id: string
  issueId: string
  licencesFolderId: string | null
  metaFileId: string | null
  missing: MissingFolders
  name: string
  /** The note for the designer, empty when none was given. */
  note: string
  /** When an editor-in-chief removed the group (`12f`). */
  removedAt: Temporal.Instant | null
  startedAt: Temporal.Instant
}

/** A group as the issue detail lists it (`12a`): with its link and how many artworks it holds. */
export type ListedGroup = GroupRow & {
  /** The artworks of its committed batches that were not discarded, as an article's row counts. */
  artworks: number
  createdAt: Temporal.Instant
  link: Link | null
}

export type NewGroupAttempt = {
  at: Temporal.Instant
  formKey: string
  issueId: string
  name: string
  nameKey: string
  note: string
  startedBy: { email: string; name: string }
}

/**
 * What _Upravit skupinu_ came to (`12f`). Every refusal wrote nothing: the group gone or removed,
 * its issue closed, a name or note another editor saved meanwhile (`changed-meanwhile`), a name the
 * issue took meanwhile (`name-taken`).
 */
export type EditGroupOutcome =
  | { kind: 'saved' }
  | { kind: 'changed-meanwhile' }
  | { kind: 'name-taken' }
  | { issueName: string; kind: 'closed' }
  | { kind: 'gone' }

export type GroupEdit = {
  id: string
  /** A new `_meta.json`, when the old one was deleted for good and the rename made it again. */
  metaFileId?: string
  name: string
  nameKey: string
  note: string
  /** What the dialog showed, which must still be the row's. */
  shownName: string
  shownNote: string
}

/** What _Odebrat skupinu_ came to in the database (`12f`), before Drive is asked anything. */
export type RemoveGroupOutcome =
  | { kind: 'removed' }
  | { kind: 'already-removed' }
  | { kind: 'has-artworks' }
  | { issueName: string; kind: 'closed' }

export type GroupStore = {
  /** Every attempt left uncommitted, for the cleanup at startup. */
  abandonedAttempts(): Promise<GroupRow[]>
  clearMissing(id: string, kinds: readonly ArticleFolderKind[]): Promise<void>
  /** Commits the attempt and gives the group its link, in one transaction. */
  commit(id: string, at: Temporal.Instant): Promise<GroupRow>
  /** Removes an attempt whose files are in the bin, which frees its name. */
  discard(id: string): Promise<void>
  /** The name and the note as `12f` saves them, while nothing changed under the dialog. */
  edit(input: GroupEdit): Promise<EditGroupOutcome>
  findByFormKey(formKey: string): Promise<GroupRow | null>
  findById(id: string): Promise<GroupRow | null>
  /** The issue's committed groups, the newest first (`12e`: the new one heads the list). */
  listByIssue(issueId: string): Promise<ListedGroup[]>
  markForCleanup(id: string, at: Temporal.Instant): Promise<void>
  /**
   * The group marked removed, with its unsent uploads, while it can be removed (`12f`): in an open
   * issue, with no batch that is not discarded. Drive is binned after, so a refusal there is the
   * caller's to undo with `unmarkRemoved`.
   */
  markRemoved(id: string, at: Temporal.Instant): Promise<RemoveGroupOutcome>
  markMissing(id: string, kinds: readonly ArticleFolderKind[], at: Temporal.Instant): Promise<void>
  /** By issue, the committed groups, for whether an issue can be removed (`12u`). */
  countsByIssue(): Promise<Map<string, number>>
  /** By issue, the committed groups with a folder on record as missing, for _Čeká na vás_. */
  missingCountsByIssue(): Promise<Map<string, number>>
  /**
   * Every name in the issue by its key, as the dialog checks it: the groups and the attempts under
   * way. A failed attempt waiting for its cleanup is no group and does not count, though it holds
   * its name until its files reach the bin.
   */
  namesOf(issueId: string): Promise<Map<string, string>>
  /** Attempts whose cleanup failed before, safe to take while other requests run. */
  pendingCleanups(): Promise<GroupRow[]>
  setDriveId(id: string, kind: GroupDriveFileKind, fileId: string): Promise<void>
  /**
   * The attempt for this form key, created unless it exists; `name-taken` when the issue holds the
   * name already, which the unique index decides even between two requests at once;
   * `issue-removed` when the issue was removed meanwhile (`12w`).
   */
  startAttempt(
    attempt: NewGroupAttempt,
  ): Promise<{ attempt: GroupRow; isNew: boolean } | 'issue-removed' | 'name-taken'>
  /** Takes back the mark `markRemoved` set at `at`, and only that one. */
  unmarkRemoved(id: string, at: Temporal.Instant): Promise<void>
}

/** The column each file's ID is in. */
const FILE_COLUMNS = {
  'artworks-folder': 'artworks_folder_id',
  folder: 'folder_id',
  'licences-folder': 'licences_folder_id',
  meta: 'meta_file_id',
} as const satisfies Record<GroupDriveFileKind, keyof ArtworkGroupsRow>

/** The column that says since when a folder is missing (`12j`); `article` is the group's own. */
const MISSING_COLUMNS = {
  article: 'folder_missing_at',
  artworks: 'artworks_folder_missing_at',
  licences: 'licences_folder_missing_at',
} as const satisfies Record<ArticleFolderKind, keyof ArtworkGroupsRow>

function toGroup(row: ArtworkGroupsRow): GroupRow {
  return {
    artworksFolderId: row.artworks_folder_id,
    cleanupAt: optionalInstant(row.cleanup_at),
    createdAt: optionalInstant(row.created_at),
    folderId: row.folder_id,
    formKey: row.form_key,
    id: row.id,
    issueId: row.issue_id,
    licencesFolderId: row.licences_folder_id,
    metaFileId: row.meta_file_id,
    missing: {
      article: optionalInstant(row.folder_missing_at),
      artworks: optionalInstant(row.artworks_folder_missing_at),
      licences: optionalInstant(row.licences_folder_missing_at),
    },
    name: row.name,
    note: row.note,
    removedAt: optionalInstant(row.removed_at),
    startedAt: Temporal.Instant.from(row.started_at),
  }
}

/** The `count` of every issue in a query grouped by `issue_id`. */
function countsOf(result: DataManipulationResult): Map<string, number> {
  return new Map(
    (result.rows ?? []).map((row) => {
      let counted = readRow('artwork_groups', row)
      return [counted.text('issue_id'), counted.integer('count')]
    }),
  )
}

export function createGroupStore(database: Database): GroupStore {
  return {
    async abandonedAttempts() {
      /* In SQL, because the builder has no `rowid`, the order the attempts were written in. */
      let result = await database.exec(
        sql`SELECT * FROM artwork_groups WHERE created_at IS NULL ORDER BY rowid`,
      )
      return readTableRows(artworkGroups, result).map(toGroup)
    },

    async clearMissing(id, kinds) {
      for (let kind of kinds) {
        await oneAtATime(database, () =>
          database.updateMany(artworkGroups, { [MISSING_COLUMNS[kind]]: null }, { where: { id } }),
        )
      }
    },

    commit(id, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          await transaction.updateMany(
            artworkGroups,
            { cleanup_at: null, created_at: stamp(at) },
            { where: { created_at: null, id } },
          )
          let row = await transaction.find(artworkGroups, id)
          if (row === null) throw new Error('The group was not written.')
          if ((await transaction.count(links, { where: { group_id: id } })) === 0) {
            await insertLink(transaction, {
              articleId: null,
              at,
              groupId: id,
              issueId: row.issue_id,
              kind: 'artworks',
            })
          }
          return toGroup(row)
        }),
      )
    },

    async discard(id) {
      await oneAtATime(database, () =>
        database.deleteMany(artworkGroups, { where: { created_at: null, id } }),
      )
    },

    edit(input) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let row = await transaction.find(artworkGroups, input.id)
          if (row === null || row.created_at === null || row.removed_at !== null) {
            return { kind: 'gone' }
          }
          let issue = await transaction.find(issues, row.issue_id)
          if (issue === null) return { kind: 'gone' }
          if (issue.closed_at !== null) return { issueName: issue.name, kind: 'closed' }
          if (row.name !== input.shownName || row.note !== input.shownNote) {
            return { kind: 'changed-meanwhile' }
          }
          let taken = await transaction.count(artworkGroups, {
            where: and(
              eq(artworkGroups.issue_id, issue.id),
              eq(artworkGroups.name_key, input.nameKey),
              isNull(artworkGroups.removed_at),
              ne(artworkGroups.id, input.id),
            ),
          })
          /* A failed attempt waiting for its cleanup holds its name in the index too. */
          if (taken > 0) return { kind: 'name-taken' }
          await transaction.update(artworkGroups, input.id, {
            meta_file_id: input.metaFileId ?? row.meta_file_id,
            name: input.name,
            name_key: input.nameKey,
            note: input.note,
          })
          return { kind: 'saved' }
        }),
      )
    },

    async findByFormKey(formKey) {
      let row = await database.findOne(artworkGroups, { where: { form_key: formKey } })
      return row === null ? null : toGroup(row)
    },

    async findById(id) {
      let row = await database.find(artworkGroups, id)
      return row === null ? null : toGroup(row)
    },

    async countsByIssue() {
      /* In SQL, because the builder has no count per group. */
      let result = await database.exec(
        sql`SELECT issue_id, count(*) AS count FROM artwork_groups
            WHERE created_at IS NOT NULL AND removed_at IS NULL GROUP BY issue_id`,
      )
      return countsOf(result)
    },

    async missingCountsByIssue() {
      /* A group's three folders are one Callout, so one item (`12j`). With the issue folder in
         the bin its one Callout stands for every folder in it, so the groups are not counted
         beside it. In SQL, because the builder has no count per group. */
      let result = await database.exec(
        sql`SELECT issue_id, count(*) AS count FROM artwork_groups
            WHERE created_at IS NOT NULL AND removed_at IS NULL
              AND issue_id NOT IN (SELECT id FROM issues WHERE folder_missing_at IS NOT NULL)
              AND (folder_missing_at IS NOT NULL
                OR artworks_folder_missing_at IS NOT NULL
                OR licences_folder_missing_at IS NOT NULL)
            GROUP BY issue_id`,
      )
      return countsOf(result)
    },

    async listByIssue(issueId) {
      /* In SQL, because the builder has neither a subquery nor `rowid`, which tells two groups of
         one moment apart. */
      let result = await database.exec(
        sql`SELECT g.*,
              (SELECT count(*) FROM artworks a JOIN artwork_batches b ON b.id = a.batch_id
               WHERE b.group_id = g.id AND b.created_at IS NOT NULL AND b.discarded_at IS NULL)
                AS artwork_count
            FROM artwork_groups g
            WHERE g.issue_id = ${issueId} AND g.created_at IS NOT NULL AND g.removed_at IS NULL
            ORDER BY g.created_at DESC, g.rowid DESC`,
      )
      let counts = (result.rows ?? []).map((row) =>
        readRow('artwork_groups', row).integer('artwork_count'),
      )
      let linkRows = await database.findMany(links, {
        where: and(eq(links.issue_id, issueId), notNull(links.group_id), isNull(links.revoked_at)),
      })
      let byGroup = new Map(linkRows.map((row) => [row.group_id, toLink(row)]))
      return readTableRows(artworkGroups, result).flatMap((row, index) => {
        let { createdAt, ...group } = toGroup(row)
        if (createdAt === null) return []
        return {
          ...group,
          artworks: counts[index] ?? 0,
          createdAt,
          link: byGroup.get(group.id) ?? null,
        }
      })
    },

    async markForCleanup(id, at) {
      await oneAtATime(database, () =>
        database.updateMany(
          artworkGroups,
          { cleanup_at: stamp(at) },
          { where: { created_at: null, id } },
        ),
      )
    },

    markRemoved(id, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let row = await transaction.find(artworkGroups, id)
          if (row === null || row.created_at === null || row.removed_at !== null) {
            return { kind: 'already-removed' }
          }
          let issue = await transaction.find(issues, row.issue_id)
          if (issue === null) return { kind: 'already-removed' }
          if (issue.closed_at !== null) return { issueName: issue.name, kind: 'closed' }
          /* A batch the provider's page started and has not committed yet counts: its licences are
             on their way into the folder that would go to the bin. One left to the cleanup does not. */
          let batches = await transaction.count(artworkBatches, {
            where: and(
              eq(artworkBatches.group_id, id),
              isNull(artworkBatches.discarded_at),
              or(notNull(artworkBatches.created_at), isNull(artworkBatches.cleanup_at)),
            ),
          })
          if (batches > 0) return { kind: 'has-artworks' }
          await transaction.update(artworkGroups, id, { removed_at: stamp(at) })
          await transaction.updateMany(
            artworks,
            { removed_at: stamp(at) },
            { where: { batch_id: null, group_id: id, removed_at: null } },
          )
          return { kind: 'removed' }
        }),
      )
    },

    async markMissing(id, kinds, at) {
      for (let kind of kinds) {
        let column = MISSING_COLUMNS[kind]
        await oneAtATime(database, () =>
          database.updateMany(
            artworkGroups,
            { [column]: stamp(at) },
            { where: and(eq(artworkGroups.id, id), isNull(artworkGroups[column])) },
          ),
        )
      }
    },

    async namesOf(issueId) {
      let rows = await database.findMany(artworkGroups, {
        where: { cleanup_at: null, issue_id: issueId, removed_at: null },
      })
      return new Map(rows.map((row) => [row.name_key, row.name]))
    },

    async pendingCleanups() {
      /* In SQL, because the builder has no `rowid`, the order the attempts were written in. */
      let result = await database.exec(
        sql`SELECT * FROM artwork_groups
            WHERE created_at IS NULL AND cleanup_at IS NOT NULL ORDER BY rowid`,
      )
      return readTableRows(artworkGroups, result).map(toGroup)
    },

    async setDriveId(id, kind, fileId) {
      let column = FILE_COLUMNS[kind]
      await oneAtATime(database, () =>
        database.updateMany(
          artworkGroups,
          { [column]: fileId },
          { where: and(eq(artworkGroups.id, id), isNull(artworkGroups[column])) },
        ),
      )
    },

    startAttempt(attempt) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let existing = await transaction.findOne(artworkGroups, {
            where: { form_key: attempt.formKey },
          })
          if (existing !== null) return { attempt: toGroup(existing), isNew: false }
          let issue = await transaction.find(issues, attempt.issueId)
          if (issue !== null && issue.removed_at !== null) return 'issue-removed' as const
          let taken = await transaction.count(artworkGroups, {
            where: { issue_id: attempt.issueId, name_key: attempt.nameKey, removed_at: null },
          })
          if (taken > 0) return 'name-taken' as const
          let inserted = await transaction.create(
            artworkGroups,
            {
              form_key: attempt.formKey,
              id: newRowId(),
              issue_id: attempt.issueId,
              name: attempt.name,
              name_key: attempt.nameKey,
              note: attempt.note,
              started_at: stamp(attempt.at),
              started_by_email: attempt.startedBy.email,
              started_by_name: attempt.startedBy.name,
            },
            { returnRow: true },
          )
          return { attempt: toGroup(inserted), isNew: true }
        }),
      )
    },

    unmarkRemoved(id, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          await transaction.updateMany(
            artworks,
            { removed_at: null },
            { where: { batch_id: null, group_id: id, removed_at: stamp(at) } },
          )
          await transaction.updateMany(
            artworkGroups,
            { removed_at: null },
            { where: { id, removed_at: stamp(at) } },
          )
        }),
      )
    },
  }
}
