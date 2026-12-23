import { createHash } from 'node:crypto'

import type { ReportedArchive } from '../domain/reply-check.ts'
import type { ArtworkFiles } from './artwork-files.server.ts'
import { logDriveFailure } from './log.server.ts'

/**
 * Filing a consent's conversation as a PDF in the `Licence` of what it is about. The page is
 * imported as a temporary Doc in the same folder, so nobody sees it who may not see the PDF, and
 * goes to the bin once it is exported.
 *
 * The PDF carries what it is the proof of, so a run that died before writing it down, or lost
 * Drive's reply, takes the PDF it finds and makes no second one. The Doc carries the consent
 * alone: whatever an earlier run left of it goes to the bin first.
 */

export type ConsentConversation = {
  /** The batch or the clause the consent is of, unique among them all. */
  consentId: string
  /** The PDF's name without its hash, which follows it. */
  fileName: string
  /** The `Licence`, or `null` when the app knows it is missing. */
  folderId: string | null
  html: string
  /** The reply that was judged; another reply of the same consent gets a PDF of its own. */
  replyMessageId: string
}

/** What `archiveConversation` does on Drive. */
export type ArchiveFiles = Pick<
  ArtworkFiles,
  'exportPdf' | 'findTagged' | 'importHtmlAsDoc' | 'placeOf' | 'trash' | 'upload'
>

export async function archiveConversation(
  files: ArchiveFiles,
  consent: ConsentConversation,
): Promise<ReportedArchive> {
  let { consentId, folderId } = consent
  if (folderId === null) return { error: 'The Licence folder is missing.' }
  let folder = await files.placeOf(folderId)
  if (folder.kind === 'unavailable') return { error: 'Drive did not say where Licence is.' }
  if (folder.kind === 'gone') return { error: 'The Licence folder is in the bin or deleted.' }

  let pdfKey = `conversation:${consentId}:${consent.replyMessageId}`
  let docKey = `conversation-doc:${consentId}`
  let found = await files.findTagged(folderId, pdfKey)
  let leftovers = await files.findTagged(folderId, docKey)
  if (found === null || leftovers === null) return { error: 'Drive did not list Licence.' }
  for (let docId of leftovers) await binDoc(files, docId)
  let [fileId] = found
  if (fileId !== undefined) return { fileId }

  let doc = await files.importHtmlAsDoc(folderId, `_tmp_${consentId}`, consent.html, docKey)
  if (!doc.ok) return { error: 'Drive did not make a Doc of the conversation.' }
  let pdf = await files.exportPdf(doc.id)
  await binDoc(files, doc.id)
  if (pdf === null) return { error: 'Drive did not export the conversation to PDF.' }

  let hash = createHash('sha256').update(pdf).digest('hex')
  let name = `${consent.fileName} ${hash}.pdf`
  let stored = await files.upload(folderId, name, 'application/pdf', pdf, pdfKey)
  return stored.ok ? { fileId: stored.id } : { error: 'Drive did not store the PDF.' }
}

/**
 * A Doc that stays is no failure of the archive: the consent is what counts, and the Doc carries
 * its key for the next run over the consent or for whoever finds it.
 */
async function binDoc(files: ArchiveFiles, docId: string): Promise<void> {
  if (await files.trash(docId)) return
  logDriveFailure('a temporary Doc of a conversation was not moved to the bin', docId)
}
