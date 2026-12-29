# 0231. Whoever fills in the artworks form is the provider

- Date: 2026-12-29
- Issues: #1961

## Context

The page behind an artworks link asked for the name and e-mail of _the person who gives the consent_, because somebody
else could upload for the provider, and none of its sentences spoke to the reader as the provider. In production a
provider wrote the artwork's author there. The name goes into the licence PDF and the archived consent, so the evidence
named the wrong person, and neither the page after sending nor the consent request showed it.

## Outcome

- **The person who fills in the form is the provider**: they give their own name and e-mail, upload, and consent by
  e-mail. The form addresses them, and asks for each artwork's author with the artwork.
- **The page after sending and the consent request name the provider**, with the address, before „Souhlasím“. In the
  request the name stands outside the frame of the licence terms, which stay word for word.
- **Whoever finds a wrong name writes it in the reply** instead of „Souhlasím“. The reply goes to _Ke kontrole_, and the
  editors-in-chief discard the batch and ask for a new upload.

## What follows

- When somebody else has to give the consent, they get the link themselves.
- A batch's provider still cannot be corrected, and an approved batch cannot be discarded.
- The mail script compares a reply with the e-mail it answers (log 0207), so replies to requests sent without the
  provider's name are read as before.
- The same mistake coming back is a reason to weigh the required choice below again.

## Turned down

- **A required choice at each artwork between _I am the author_ and _somebody else_**: with up to 20 artworks it slows
  everybody down.
- **A note in the form for who uploads for somebody else**: a person sending another's photograph would read it as their
  case and write the author's name there again.
- **The provider's name inside the terms**: they are a licence text, sent word for word.
