# 0202. An approval holds until the Doc's content without suggestions changes

- Date: 2026-12-24
- Issues: #1772, epic #1595
- Later: 0204, 0205

## Context

An approved article turned _Upraveno po schválení_ on any later revision of its Doc. The trial on the test Drive showed
that Drive makes a revision for a suggestion too, and a rejection does not take it out of the history. Everybody with the Doc's link
may suggest, so one late remark held an approved text back from print, and the only way out asked every author
again. The issue's page and the print run each asked Drive in their own way, and the print run did not know what the
page had recorded.

## Outcome

- **A Doc that moved is compared.** The Docs API gives the content without suggestions
  (`PREVIEW_WITHOUT_SUGGESTIONS`), and it is compared with the content at the marking. The same content is the same approval.
  When it differs, the revisions say since when. If Drive lists none yet, the answer is neither yes nor no, and the next check
  asks again.
- **Words and formatting both count.** The authors agreed to a PDF, which shows both.
- **Only a SHA-256 is kept**, `final_versions.doc_content_hash`. It is read on both sides of the PDF's export and kept
  only when the Docs API gives one `revisionId` both times. Equal content is not enough: an edit taken back meanwhile may
  be in the PDF.
- **What cannot be ruled out is a change.** The elements that can be compared are listed by name, so a picture, an equation or
  whatever Google adds later makes every later revision count, as does a version without a hash.
- **One function answers both the issue's page and the print run**, and an edit either finds goes on
  the marking, so they cannot part for good. It stays recorded when somebody takes the edit back.

## What follows

- **A version marked before the column keeps the old rule**, every revision counts. Nothing is filled in afterwards.
- Changing how the content is written before it is hashed (`app/domain/doc-content.ts`) makes approved articles whose
  Doc has a later suggestion count as edited. One with only a later comment has no revision to explain the difference, so every
  print run fails over it, and two in a row put the banner over every screen, while its page says _Schváleno_ and offers
  nothing. Such a change of the code therefore has to keep the hashes comparable, or mark them as an older kind that counts
  as none. Google describing the same Doc in another way would do the same. Nothing wrong is printed either way.
- **A Doc without a hash rests on the revisions alone**, and Drive lists them late: in the hand trial an edit was still
  missing after 135 seconds, and one typed two seconds before the print run went to print, from a Doc with a hash too, as
  the run compared only once `modifiedTime` had moved. Log 0204 closes it.
- **Line numbers turned on in a Doc are not in the Docs API's answer**, so an article stays _Schváleno_ after them. The trial
  found a ticked item of a checklist and a watermark noticed. A cover picture was not tried: Google does not offer it in a Doc
  with pages.
- Whether Google answers with the same content before a suggestion and after its rejection is checked by hand
  ([real-drive-round-trip.md](../../apps/publikace/docs/real-drive-round-trip.md) § The print folder). If it does not,
  the article waits as before, and what differs has to be left out of the comparison.
- Approved Docs with pictures that keep losing their approval to suggestions would be a reason to compare pictures as well.

## Turned down

- **Words alone**: removed italics or a lost heading would go to print without the authors.
- **Comparing two exports**: Google renders the same Doc to other bytes each time.
- **Filling in the hash of the versions already approved**: code to keep for the few articles of one issue.
- **Back to _Schváleno_ by itself once an edit is taken back**: the state would change with nobody acting, and nobody
  asked for it.
