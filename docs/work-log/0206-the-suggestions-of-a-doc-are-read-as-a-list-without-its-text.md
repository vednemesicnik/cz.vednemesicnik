# 0206. The suggestions of a Doc are read as a list, without its text

- Date: 2026-12-25
- Issues: #1750, epic #1595

## Context

The comment digest read every open article's whole Doc to find the IDs of its suggestions, and so did the
marking of a final version, twice (logs 0195, 0200). Since 30 September 2026 the Docs API can list the
suggestions beside the comments. Its documentation does not say whether the IDs are those the text is
marked with, nor which kinds of suggestions are in the list.

Both were compared on the test Drive, a suggestion of each kind at a time (#1750 has the table): in the text,
tables, headers, footers, footnotes, nested tabs and the styles of the whole document, written through the API and
the common ones by hand in the editor too. Every ID was in both, and the list did not lag behind the text while
somebody typed, undid, accepted and rejected.
A Doc with 600 suggestions, all but two of them closed, had all 600 in the list.

## Outcome

- **Both callers ask for the list alone.** No text of a Doc comes with it. The stored hashes keep their meaning, so
  nobody is told of an open suggestion again.
- **A suggestion counts unless it is accepted or rejected.** The list keeps those too. A status the app does not
  know is an open suggestion: a marking refused by mistake is seen at once, a version let through is not.
- **An answer has to carry the Doc's ID.** A Doc without suggestions answers without the list, so nothing else
  tells it from an answer Google left short.

## What follows

- What the comparison rests on is seen, not promised by Google. If authors are told of old suggestions
  again, or an approved PDF shows a suggestion, this is the first place to look.
- Not tried: a date chip, a dropdown, an equation and a suggestion inside a drawing.
- The app still reads the text of a Doc whose approved version it has to compare (log 0202), which is another reading.
- The current state is in [architecture.md](../../apps/publikace/docs/architecture.md)
  § Background work.

## Turned down

- **Asking for the summary Google writes of each suggestion**: it quotes the text, and nothing here needs it.
- **Reading more Docs at once** now that an answer is small: the limit is the number of readings a minute, not
  their size.
