# 0252. An article ends with two equal ways on, joining the newsroom and supporting the magazine

- Date: 2027-01-01
- Issues: #2090

## Context

An article ended with one quiet grey panel, the invitation to the newsroom (log 0163). Nothing told
whoever finished reading that the magazine can be supported: `/donate`, opened after that entry,
was linked only from the footer and from `/organization`. The panel had nearly the footer's own grey and
left half of its row empty, and the newsroom did not like the same panels on `/organization`.

Log 0163 turned down anything louder than that panel, since an invitation repeated under every
article reads as an advertisement. That was reasoning, not a test.

## Outcome

**Every article ends with two ways on of equal weight**, _Přidejte se k redakci_ and _Podpořte nás_,
in previews too, and the same for everybody. Neither is the page's main action, so both buttons are
outlined and look the same.

**They stand on the page's own ground under one line in the signature gradient** (design `12a`,
`12d`), with no box and no fill. The line and the buttons carry the colour. It is louder than the
panel, and still neither a coloured block nor anything that sticks or opens by itself.

**Where a public page ends with ways on, one component draws them**, `NextSteps`, after the design
system's component of that name: under an article, on `/organization` (`15c`) and on `/editorial-board`
(`15a`), each with its own ways on.

## What follows

Nobody has measured whether readers notice the closing or what they do with it, and nothing on the
web counts it. Donations or enrolments that stay as they were, or readers who find it a nuisance, are
a reason to revisit it.

There are two ways on at most, and podcast episodes have none. The gradient line stands once on a page
and means its end; sections inside a page are divided by a grey line.

The web's `Button` and `LinkButton` have a `tone` for the outline, as the design system does. The
other tones and variants come when a screen needs them.

## Turned down

- **A second grey panel beside the first**: the look the newsroom does not like, twice.
- **A coloured panel, or two tinted ones**: drawn and compared. The first looks like an
  advertisement, the others like a `Callout`.
- **A solid button for one of the two**: it would name that way on the main one.
- **The sentence of `/organization` with the grants**: its link to them would be a third way on.
