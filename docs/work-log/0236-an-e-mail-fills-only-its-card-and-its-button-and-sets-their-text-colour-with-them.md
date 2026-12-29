# 0236. An e-mail fills only its card and its button, and sets their text colour with them

- Date: 2026-12-29
- Issues: #1964, #1965, #1966

## Context

Since 18 November 2026 Publikace set the licence and the editorial clause apart by a border alone,
with no ground, because a mail client in dark mode repaints what an e-mail colours. Žádosti sets
a person's reason on a tinted ground, so the same part looked different in each app, and Publikace
built its frame twice. #1965 drew one card for all of them in the design system (`EmailMessage`).

## Outcome

- **An e-mail sets no colour of text or ground, except on two filled areas**: the card and the
  primary button. Each sets its ground and its text's colour on the same element, so the pair stays
  readable whether a client keeps it, turns it or drops it. The one text with a colour and no ground
  is the message quoted under an answer (`13h`), greyed as mail clients grey one. Fakturace's
  invoice e-mail follows the invoice's own drawing and stays outside this.
- **The card is a table with one cell.** The cell carries the ground, the text's colour and the
  padding, because Outlook for Windows ignores a padding elsewhere. A contract and a person's
  reason use the same one.
- **The parts are written once**, in `packages/server-kit/mail/body.server.ts`, with their colours
  in `email-colors.ts`, which a test holds to the design system's tokens.
- **The look of a contract changes without its text.** The numbers of the artworks are typed, not
  made by a list: a client may put a list's numbers into the text it quotes, and the reply check
  compares that text with the e-mail it answers (log 0207).

## What follows

- A colour of an e-mail is a role in `email-colors.ts`, never a value in an app.
- Publikace's tests hold the whole consent request and the whole clause as literal text. A failure
  there is a change of a contract, not of its look.
- Žádosti and Schůzky move their own parts onto the kit's in #1967.
- A client that makes the card unreadable in dark mode would be a reason to go back to a border.

## Turned down

- **A border without a ground everywhere.** It has nothing for a client to repaint, but it does not
  fit the other apps' e-mails, and a pair of colours on one element answers the same worry.
- **The button's ground on the cell alone.** The white label would stand on nothing in a client that
  drops the cell's ground, so the link carries it too.
