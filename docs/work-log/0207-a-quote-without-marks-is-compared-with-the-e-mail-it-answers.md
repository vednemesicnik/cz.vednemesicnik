# 0207. A quote without marks is compared with the e-mail it answers, and must be whole

- Date: 2026-12-25
- Issues: #1774

## Context

Outlook and Seznam quote an e-mail under a block of headers, with no `>` on its lines. `SCRIPT__Mail__Reply_Check` cut
everything from that block down. _Souhlasím_ above it and an objection under it was therefore an exact consent, and
nobody learned of the objection. Whether it ever happened to a provider or an author was not checked, but the live
script took such a reply, written from Outlook for Mac on 2026-12-25, for a consent. Building it showed other words
lost on the way: the numbers in „Souhlasím 1, 2“, and what stands under a phone's footer or beside „… napsal:“.

## Outcome

- **A consent is exact only when nothing else in the message is the person's**, and the script has to know it for
  certain. Whatever it cannot tell goes to `/review`.
- **An unmarked quote has to be the whole of one of the newsroom's e-mails in the thread**, from its first word to its
  last. Only letters, digits, „?“ and signs such as 👎 are compared, so a client may wrap and indent it as it likes.
- **The headers above it are checked word by word**: the thread's people and subject, a date. Words typed among them
  are the person's.
- **The script hands such a reply over with `> ` before the lines it recognised, the headers too.** Only it holds the
  conversation, so only it can tell them. The app shortens the marked lines of a long reply first and, when that is not
  enough, leaves out its middle, so the objection at its end is kept. The card folds a quote that opens with „> Od:“.
- **A quote marked with `>` is read by its marks**, as before.
- **A clean _Souhlasím_ from Seznam's web mail now counts.** It had always gone to a person, for the marks Seznam puts
  around the quote. Real replies from it and from Outlook for Mac were read by the new code before it was released.

## What follows

- A real consent goes to a person when the quote was shortened, when a mail server put a banner into it, when a
  company's footer stands under it, or when its headers hold a name the thread does not, such as the one the client has
  for somebody in its contacts.
- Not found: words on a line the client itself marks with `>`, text under a signature's `-- `, words that go on in a
  phone's footer („Odesláno z iPhonu bez obrázku“), a link alone on a line inside the quote, a picture in a reply that is
  only HTML, and formatting such as a clause struck through.
- The comparison works on any e-mail the newsroom sent into the thread, so a change to the words of a request needs no
  change there.
- **A client whose clean _Souhlasím_ ends in `/review`** is a reason to extend the rule, with the shape of its reply in
  the script's `scripts/reply-reading.test.mjs`.
- It changes direction from log 0203, which turned down comparing the quote with the e-mail that was sent. There a
  wrong match would have hidden a line on the card. Here a line is marked only when it continues the e-mail word for
  word, and a short line beside the person's own stays in sight.

## Turned down

- **A share of the words that has to agree**: a short objection is lost in a long clause.
- **The words without their order**: „bez“ and „obrazových děl“ are in the request too.
- **Comparing the marked quotes as well**: it would find an objection typed on a marked line, but any small change
  Gmail makes to a quote would send its consents to a person, and today they pass.
- **Comparing in the app**: the script decides for its other callers too, which walk the sheets of the older issues.
