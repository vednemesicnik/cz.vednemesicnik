# 0197. The app asks the mailbox about replies itself, and files a consent under a key of its own

- Date: 2026-12-23
- Issues: #1752, epic #1595

## Context

`SCRIPT__Publication__Artwork_Replies` took the open batches from the app every thirty minutes, asked
`SCRIPT__Mail__Reply_Check` about them, made the PDF of a consent and reported all of it back. Only the mailbox
needs Apps Script. The job sends no e-mail, so it tries the reading of the mailbox from the app before the
article approvals (#1599) depend on it.

## Outcome

- **The app calls `Reply_Check` in the scripts' signed envelope** and never gets the mailbox's credentials. What
  the checker did not give in full is `failed`, never „no reply“ (log 0071).
- **Every reply is written down before anything is archived.** The script reported a batch only with its PDF, so
  one slow archive held back the replies of the others. What to archive is read from the database after that
  write, not from what the run knew when it started.
- **The PDF carries the batch and the reply it proves** (`publikaceAttempt`), and the temporary Doc the batch
  alone. A run looks for both first, so nothing is made twice and nothing is left behind, with no claim and no new
  column.
- **The words of the PDF are the script's, its look is not.** The script turned HTML into a PDF directly;
  Drive offers the app only the way through a Doc, which drops frames and some styles.
- **An e-mail's HTML is written anew from a list of allowed tags**, by `parse5`. Pictures are left out, because
  Google would fetch them from a stranger's server when it makes the Doc.
- **It runs at :10 and :40.** The digests have the hour and the print handoff the half, which then copies what a
  consent from either run let through. `ExactTimes` in minutes has an `offset` for it. The approvals get :20 and
  :50.
- **Missing variables fail the job, not the app.** A missing Mailer stops the start, but here proofreading and
  everything else would stand still for one job.

## What follows

- **Before the release that carries this**, `PUBLIKACE_GAS_MAIL_REPLY_CHECK_URL` and `…_SECRET` are set in Fly, and
  the look of the PDF is compared by hand
  ([real-drive-round-trip.md](../../apps/publikace/docs/real-drive-round-trip.md) § The replies about artworks).
- **Right before it is merged**, `/settings/jobs` must not show _Odpovědi k obrazovým dílům_ as _Běží_, nor its last
  run without an end; otherwise wait for the script's next run. After the deploy the script's claims answer 404 and
  it files nothing more. The app never sees a PDF the script made without reporting it, and would file a second.
- The script, its trigger, its deployment and its variables retire by hand once the release is proven (#1754), with
  `artwork_batches.claim_key`, `claimed_at` and the ten minutes' wait.
- **For #1599**: the client takes any items, and `archiveConversation` and `conversationHtml` any consent, its file
  name, its heading and its note.
- The current state is in [architecture.md](../../apps/publikace/docs/architecture.md) § Background work.

## Turned down

- **A PDF library in the app**: a new way to lay out strangers' HTML, for a look alone.
- **A migration with a state for „being archived“**: the key on Drive says the same and survives a lost answer.
- **The hour and the half**: the job would meet a digest or the print handoff in every run, and neither's
  measurement would have a quiet window.
- **Looking for the PDF of a consent that no longer holds.** When a run dies between the upload and its write, and
  the provider takes the consent back before the next one, the PDF stays in `Licence` with nothing pointing at it. The script had the
  same gap; closing it would cost a search on Drive for every reply that changes, for two rare things at once.
