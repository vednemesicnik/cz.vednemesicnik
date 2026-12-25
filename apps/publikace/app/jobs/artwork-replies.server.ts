import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'

import type { ArtworkRepliesStore, OpenBatch } from '../data/artwork-replies.server.ts'
import { CONSENT_SUBJECT_PREFIX } from '../domain/artwork.ts'
import {
  type ConsentRequest,
  type RepliesDependencies,
  readReplies,
} from './read-replies.server.ts'

export type ArtworkRepliesDependencies = RepliesDependencies & { replies: ArtworkRepliesStore }

/** How long after its start a run begins to archive another consent. */
const STARTING_LIMIT = Temporal.Duration.from({ minutes: 7 })

/**
 * When every call still going on is cut off, so that a run ends within `RUN_LIMIT_MINUTES` however
 * slowly Google answers.
 */
const CALLS_LIMIT_MS = 9 * 60_000

/* The PDF's words, the same in every consent of an article archived before. */
const PDF_HEADING = 'Souhlas s užitím obrazových děl – konverzace'
const HOLDER_LABELS = { article: 'Článek', group: 'Skupina obrazových děl' }
const VERIFIED_NOTE = 'Odpověď poskytovatele byla ručně posouzena jako souhlas.'

/** One run of the reply check of artworks: `readReplies` over every open batch. */
export function createArtworkReplies({
  replies,
  ...dependencies
}: ArtworkRepliesDependencies): () => Promise<JobReport> {
  let { now } = dependencies
  return async () => {
    let deadline = now().add(STARTING_LIMIT)
    let signal = AbortSignal.timeout(CALLS_LIMIT_MS)
    let requests = (await replies.listOpen()).map(consentRequest)
    let error = await readReplies(dependencies, replies, requests, {
      hasTime: () => Temporal.Instant.compare(now(), deadline) < 0,
      log: { job: 'artwork replies', request: 'batch' },
      signal,
    })
    return { error, summary: null }
  }
}

function consentRequest(batch: OpenBatch): ConsentRequest {
  return {
    consentId: batch.id,
    fileName: `${batch.providerName} - obrazová díla`,
    id: batch.id,
    licencesFolderId: batch.licencesFolderId,
    page: {
      facts: [
        { label: 'Poskytovatel', value: batch.providerName },
        { label: 'E-mail', value: batch.providerEmail },
        { label: HOLDER_LABELS[batch.holder.kind], value: batch.holder.name },
      ],
      heading: PDF_HEADING,
      verifiedNote: VERIFIED_NOTE,
    },
    sender: batch.providerEmail,
    /* The name the request went under, which a rename since does not change. */
    subjectContains: [batch.requestName],
    subjectPrefix: CONSENT_SUBJECT_PREFIX,
    subjectTag: batch.tag,
  }
}
