import { driveFileUrl } from '../../domain/artwork.ts'
import type { ForeignFile } from '../../domain/issue-fixes.ts'
import { folderUrl } from '../../domain/issue.ts'
import type { ForeignChild } from '../../drive/own-folder-bin.server.ts'

/** A person's files as the removals' Callout names them: each one and its folder a link (`12w`). */
export function foreignFilesOf(files: readonly ForeignChild[]): ForeignFile[] {
  return files.map((file) => ({
    folderHref: folderUrl(file.folderId),
    folderId: file.folderId,
    folderName: file.folderName,
    href: file.isFolder ? folderUrl(file.id) : driveFileUrl(file.id),
    name: file.name,
  }))
}
