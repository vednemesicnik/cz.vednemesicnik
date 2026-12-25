# 0207. A quote without marks is compared with the e-mail it answers, and must be whole

- Date: 2026-12-25
- Issues: #1774

## Context

Outlook and Seznam quote an e-mail under a block of headers, with no `>` on its lines. `SCRIPT__Mail__Reply_Check` cut
everything from that block down. _Souhlasím_ above it and an objection under it was therefore an exact consent, and
nobody learned of the objection. Whether it ever happened in production was not checked.

## Outcome

- **A consent is exact only when nothing else in the message is the person's**, and the script has to know it for
  certain. Whatever it cannot tell goes to `/review`.
- **An unmarked quote has to be the whole of one earlier message of the thread**, from its first word to its last. Only
  letters, digits, „?“ and pictographs are compared, so a client may wrap and indent it as it likes.
- **The script hands such a reply over with `> ` before the lines it recognised.** Only it holds the conversation, so
  only it can tell them. The app needs nothing new to keep the objection when it shortens a long reply, and the card
  folds the quote as any other once it knows the block of headers.
- **A quote marked with `>` is read by its marks**, as before.

## What follows

- A real consent goes to a person when the quote was shortened, when a mail server put a banner into it, or when a
  company's footer stands under it.
- Not found: words on a line the client itself marks with `>`, text under a signature's `-- `, and formatting such as a
  clause struck through.
- The comparison works on any message of the thread, so a change to the words of a request needs no change there.
- **A client whose clean _Souhlasím_ ends in `/review`** is a reason to extend the rule, with the shape of its reply in
  the script's `scripts/reply-reading.test.mjs` and, for its headers, in `reply-parts.test.ts`.
- It changes direction from log 0203, which turned down comparing the quote with the e-mail that was sent. There a wrong
  match would have hidden a line on the card. Here a line counts as quoted only when it continues the e-mail word for
  word, and every difference stays in sight.

## Turned down

- **A share of the words that has to agree**: a short objection is lost in a long clause.
- **The words without their order**: „bez“ and „obrazových děl“ are in the request too.
- **Comparing the marked quotes as well**: it would find an objection typed on a marked line, but any small change
  Gmail makes to a quote would send its consents to a person, and today they pass.
- **Comparing in the app**: the script decides for its other callers too, which walk the sheets of the older issues.
