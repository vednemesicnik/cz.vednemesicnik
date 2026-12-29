import type { Invoice } from './invoice.ts'

/**
 * What the customer was actually handed, frozen — one row per rendered PDF.
 *
 * **A lookup of what was. The valid invoice is the one saved last.** That sentence decides
 * three things this file would otherwise leave looking arbitrary: only the current version can
 * be downloaded, only its hash is checked before a send, and the attachment carries no version
 * in its name. An older version is a record, not a second document.
 *
 * The requirement is `5c` in `22 Vystavení a editace faktury` — quoted rather than the line on
 * the screen, which is design's to reword: *"Uložením vzniká nová verze dokladu, ale ne nový
 * soubor: na Disku leží vždy jen poslední PDF pod týmž jménem […] co v které verzi stálo, drží
 * aplikace jako data."* The version 2 e-mail then says it replaces the earlier one. One
 * `fileId` on the invoice cannot carry a list of versions at all, so the invoice holds none and
 * this does.
 *
 * ## Three layers, and this is the middle one
 *
 * Facts live in the invoice and move under the state rules; the PDF on Drive is whichever
 * render came last; this sits between them and answers **"what did this document say?"** for a
 * version nobody can edit any more — which is the only question an older version answers.
 *
 * ## Why the snapshot is JSON of the inputs, not the HTML
 *
 * HTML is only faithful together with the CSS and the fonts that rendered it. Store the
 * markup, change a stylesheet, and the record quietly starts lying — so either the whole
 * design system gets versioned too, or the archive is approximate. The render *input*
 * reproduces the document deterministically, stays small, and stays diffable, which is
 * what `invoice-diff.ts` already works with.
 *
 * That last part is not hypothetical: `5c` shows the correction form annotating a changed
 * line with *"In version 1 8,400.00 Kč"* and summarising *"1 field changed · amount
 * unchanged"*. Both are read straight off the previous snapshot, so this is working data
 * rather than an archive nobody opens.
 *
 * There is deliberately no template identifier beside the snapshot. The sheet has exactly
 * one letterhead — `27 Doklad` 6a, no logo, 6b's logo variant having been dropped rather
 * than left unimplemented — so a column naming it would record nothing. If a second
 * layout is ever drawn, that is when this needs to say which one printed.
 *
 * `27 Doklad` 6b is where that decision is written out, and it is deliberately the citation
 * here rather than the pull request that carried out the removal: the card survives file
 * moves and rewritten history, and it is the only place the whole reason is kept.
 */
export type DocumentVersionId = string

export type DocumentVersion = {
  /**
   * Minted by the caller **before** rendering, and used as the render's idempotency key.
   *
   * That ordering is the point. A retry after a timeout carries a fresh signature, so the
   * id is the only thing telling the far end that two attempts are one render — without
   * it a lost response costs a duplicate document on Drive. It also means a failed render
   * writes nothing here: the row is only ever inserted once the hash exists, which is the
   * whole reason the row is worth having.
   */
  id: DocumentVersionId
  /**
   * The file this version was filed as — not an identity of the version.
   *
   * A document keeps one file and every render overwrites it, so the versions of one document
   * share this id. Rows filed before that was settled still point at a file of their own; both
   * shapes read the same way and neither is worth migrating.
   */
  fileId: string
  /** Resolves to whatever that file holds now — for an older version, a later document. */
  fileUrl: string
  /**
   * What the file is called where it was filed — the name the customer sees on the
   * attachment, assembled on the far side from `number` and `version`.
   *
   * Null when the render did not report one. The app does not go and ask Drive: the file may
   * hold a later version by then, and the name would be a guess about this one.
   */
  fileName: string | null
  invoiceId: string
  /**
   * Of the bytes filed as this version. Answers *"is this the file we sent?"* — on the current
   * version, where those bytes are still what `fileId` holds.
   *
   * **On an older version it has no counterpart to compare against.** The file has been
   * overwritten since, so this is a record of what went out rather than a checksum of anything
   * fetchable. The send path reads the current version only, so nothing in the app is misled;
   * a reader a year from now would be, which is the whole reason this paragraph exists.
   */
  sha256: string
  /** Of the same bytes the hash covers. Absent for the same reason `fileName` is. */
  sizeBytes: number | null
  /** The invoice as it stood when this version was rendered, without the versions before it. */
  snapshot: Invoice
  /** 1-based, per document. `5c` speaks of "version 1" and "Save and send version 2". */
  versionNumber: number
  createdAt: Temporal.PlainDateTime
  /** Display name of whoever caused the render. */
  createdBy: string
}

/**
 * Everything about a version except what only storage can decide.
 *
 * `versionNumber` is assigned by the repository in the transaction that inserts the row —
 * two renders racing for number 2 is the same problem as two invoices racing for a
 * document number, and it gets the same answer.
 */
export type DocumentVersionDraft = Omit<
  DocumentVersion,
  'createdAt' | 'invoiceId' | 'versionNumber'
>

/** Newest first — the order the document detail lists them for download. */
export function compareByNewestVersion(left: DocumentVersion, right: DocumentVersion): number {
  return right.versionNumber - left.versionNumber
}

/**
 * The version the customer is currently understood to hold, or null before the first
 * render.
 *
 * "Current" is the highest, not the last written: nothing rewrites history here, but
 * reading it as a maximum means a caller cannot be misled by the order rows come back in.
 */
export function currentVersion(versions: readonly DocumentVersion[]): DocumentVersion | null {
  let current: DocumentVersion | null = null
  for (let documentVersion of versions) {
    if (current === null || documentVersion.versionNumber > current.versionNumber) {
      current = documentVersion
    }
  }
  return current
}
