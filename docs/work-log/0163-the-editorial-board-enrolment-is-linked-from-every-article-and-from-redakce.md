# 0163. The editorial-board enrolment is linked from every article and from *Redakce*

- Date: 2026-12-17
- Issues: #1529, #385
- Later: 0188, 0252

## Context

The editorial-board enrolment form (`/editorial-board/enrolment`, design 15e) had no link from
anywhere: decision 16 of #385, carried into 15e and assumed by logs 0065 and 0066, which call it
"the form from the leaflet". The only way to it was the QR code on a leaflet handed out at a
meeting. The decision came from the premise that the newsroom recruits only at meetings, and was
never argued on its own merits.

On 17 Dec 2026 the newsroom dropped that premise: it is short of people, and a reader who has just
finished an article written by other students is the person it is looking for. Articles are also
the pages people land on from shares.

## Outcome

**The form is linked from the site.** Every article page, including draft and archived previews,
and `/editorial-board` end with one panel, `EditorialBoardInvitation`, that links to the form in the
same tab (design 12a and 12d for the article, 15a and 15b for *Redakce*). The leaflet's QR
code leads to the same address. The form does not change with where someone came from: no
parameter, nothing stored.

**The form has `‹ Redakce` above its headline.** A pathless layout,
`routes/editorial-board/__layout`, gives `/editorial-board` and the form a `Redakce` breadcrumb, as
`grants/__layout` does for the grants.

**It is still not indexed.** `noindex, nofollow` and `X-Robots-Tag` stay, and there is still no
`robots.txt` entry, since a `Disallow:` line would publish the path it hides. The membership
application of the association (`/organization/membership/application`) stays hidden.

**The panel is the About page's next-step surface (15c), shared.** Its look moved from
`routes/organization/_styles.module.css` into `app/components/next-step-area*`, which the About
page's membership area uses too.

## What follows

**No new limit protects the Mailer.** Each submission sends a confirmation e-mail to whatever address
was typed; submissions spread over many IPs and addresses could use up the Mailer's daily quota,
which the site's other automatic e-mails share. The existing limits (20 submissions an hour per IP,
5 enrolment e-mails an hour per address, log 0065 and 0066) stay. The path was already public in
this repository; links make it easier to find, not newly reachable. Refused sends in the Mailer's
mailbox are the signal to revisit this.

Applications from the web reach the chief editors through the Monday reminder (#958), so a release
carrying the links waits for its first real reminder to arrive.

## Turned down

- **A `Callout`, a full-width band, a sticky bar or a dialog** — the design drew a quiet panel (12a), since an
  invitation that repeats under every article reads as an advertisement the louder it is.
- **A form that changes by where someone came from** (a parameter, a different sentence): nothing
  needs to know, and it would be something to store.
- **A rate limit added now** for the Mailer quota: no evidence of abuse yet, and the limits above
  already bound one sender.
