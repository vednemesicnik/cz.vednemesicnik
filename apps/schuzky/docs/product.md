# Product

What Schůzky does, for whom, and the rules every screen follows. The screens themselves are in
the design canvas ([design-project.md](design-project.md)); anchors such as `13a` point there.
Open questions are on the canvas page `03 K rozhodnutí` and in [review-2026-11-23.md](review-2026-11-23.md).

## Purpose

Agree on a date for a meeting of the association (Vedneměsíčník, z. s.) without e-mail
threads, and nudge people who work with the association to ask for an account on the domain
`@vednemesicnik.cz`, while staying usable without one.

Accounts on the domain are held by members of the association **and by the editors-in-chief**,
who get one whether or not they are members. A domain account therefore means "works with the
association", not "is a member".

## People

| Who               | Identity                                                      | Can                                                                                                                           |
| ----------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Domain user**   | Google sign-in, account on `AUTHORIZED_DOMAIN`                | see the meetings they organise or are invited to, vote with their calendar beside the dates, organise (if allowed, see below) |
| **Organiser**     | a domain user who created the meeting                         | everything above, plus invite more people, edit, choose the date, cancel                                                      |
| **Guest**         | the address the invitation went to, proven by a personal link | vote in that one meeting, change the vote, follow a link to request a domain account                                          |
| **Visitor**       | anybody who holds the open link, nothing proven               | send a name, an address and a vote, which count only once the address is confirmed                                            |
| **Administrator** | a named domain user (`INITIAL_ADMIN_EMAIL`, then Settings)    | connect the app account, pick the association's calendar, decide who may organise, see job runs and start a job               |

A guest gives their name with their first vote; the other invitees see it beside the vote, or
only the organiser does when the votes are hidden. It is kept for the guest's later meetings,
where the name field comes filled in.

**The open link** (`17b`) is one link per meeting for a group chat or a mailing list, where the
organiser knows the group but not every address. It is off unless the organiser turns it on when
creating the meeting (`12a`), where the organiser alone is then enough, or later from ⋯ (`17a`), and
only while voting. While voting, the organiser's page shows it to copy at any time, to issue a new
one, which stops the old one for everybody who has it, or to turn it off. A domain user who opens it
signed in becomes an invitee at once (`17g`). Anybody else gets the visitor's form (`17c`): a name,
an address and the vote, with a line to sign in with Google for members. Sending it records nothing
anybody sees and sends one confirmation e-mail to the address typed (`17e`, `17f`); the vote counts
when its link is first opened, and the address becomes an invitee, a guest who came through the
link or a domain user after the sign-in. The answer is the same for an invited address and a
stranger's. The organiser sees who came through it, marked _přes odkaz_, and while voting runs can
remove such a person from ⋯ in the overview (`17h`); nobody the organiser invited can be removed.
Their vote and their links go with them, and a confirmation e-mail still in their inbox no longer
adds them back.

Technical accounts on the domain (`publikace.app@`, `web.app@`, `oznameni@`, `zadosti@`, `schuzky.app@`, `schuzky@`…) can
sign in like anybody on the domain, but nobody invites them, so they see nothing. Who may
_organise_ is a list of groups in Settings (`16a`), so a technical account cannot create
meetings either. The first list is Výbor spolku, Šéfredakce and Redakční rada; the administrators
change it, and the code holds none.

## The journey

```mermaid
flowchart LR
  A[Organiser creates meeting<br/>12a] --> B[App e-mails every invitee<br/>10b]
  A -. open link 17b .-> M[One link in a chat]
  M --> D
  M --> N[Visitor's form 17c<br/>confirmation e-mail 17f]
  N -- guest --> G
  N -- domain address --> D
  B --> C{Domain account?}
  C -- yes --> D[Google sign-in<br/>10a]
  C -- no --> E[Personal link<br/>10b]
  D --> F[Vote with own calendar<br/>13a]
  E --> G[Vote without calendar<br/>13b]
  G -. optional .-> H[Request a domain account<br/>Žádosti, 15e]
  F --> I[Organiser sees votes<br/>14a]
  G --> I
  I --> J[Organiser confirms date<br/>14c]
  J --> K[Google Calendar event<br/>with guests and Meet 14e]
  K --> L[Google sends invitations;<br/>RSVP lives in the calendar]
```

## Meeting states

```mermaid
stateDiagram-v2
  [*] --> Voting: created (12a)
  Voting --> Voting: vote, edit, invite more
  Voting --> PickDate: voting deadline passed (14b)
  PickDate --> Voting: deadline extended
  Voting --> Confirmed: organiser confirms (14c)
  PickDate --> Confirmed: organiser confirms (14c)
  Confirmed --> Confirmed: date or texts changed, same event (14e)
  Confirmed --> PickDate: event deleted in Google Calendar
  Voting --> Cancelled: organiser cancels
  PickDate --> Cancelled: organiser cancels / 14 days after the last proposed date
  Confirmed --> Cancelled: organiser cancels (event deleted)
  Confirmed --> Past: end of the confirmed date
  Past --> [*]: deleted after retention
  Cancelled --> [*]: deleted after retention
```

| State                         | Tag (`StatusTag tone`)                    | Shown as                                | Who acts                     |
| ----------------------------- | ----------------------------------------- | --------------------------------------- | ---------------------------- |
| Voting                        | `running`                                 | _Hlasuje se_                            | nobody has to                |
| Voting, invitee has not voted | `waiting`                                 | _Čeká na váš hlas_                      | the invitee                  |
| PickDate                      | `waiting` (organiser), `running` (others) | _Vyberte termín_ / _Hlasování skončilo_ | the organiser                |
| Confirmed                     | `done`                                    | _Potvrzeno_                             | nobody                       |
| Past, Cancelled               | `neutral`                                 | _Proběhlo_, _Zrušeno_                   | nobody, archive only (`11d`) |

An invitee has not voted until they send a vote, and again while a date added since has none of
theirs (`13f`: _Čeká na váš hlas u nového termínu_). The organiser sees _Hlasuje se_ while voting,
whether or not they have voted (`13a`, `14a`).

Every move follows the diagram and nothing else: `domain/meeting-state.ts` holds it as one table,
and a meeting moves only by an update that names the states the table lets into the new one
(`architecture.md` § Data model). _PickDate_ is not written when the deadline passes: a meeting
stored as _Voting_ is read as _PickDate_ from the day after its deadline, a Prague date, on its page,
in the overview and in every write, so nobody votes, joins through the open link or confirms a
vote from its e-mail after the deadline. The organiser can **extend** it from ⋯ while it waits for
its date (`14i`): the new last day is today or later and before the nearest proposed date still to
come, the votes stay, and nobody is e-mailed. With no such day left, ⋯ does not offer it (`14b`).
The organiser confirms a date with _Vybrat_ beside it in _Termíny_ (`40b`), before the deadline too,
for every date still to come; confirming ends voting that day.

**_Termíny_** is the organiser's own section over the votes while voting runs and while a date waits
to be picked, with a single date too: every date with its counts, the names of those who chose
_Nemůžu_ and _Když to bude nutné_, and _Vybrat_. The dates stand from the one that suits most people
(§ Votes and what stands in for one); the table under it keeps them by time.

The organiser's own vote is one line over _Termíny_, its dates with their choices (`14a`); the
form opens at `/m/{key}/vote`. After the deadline the invitees' form gives way to the same line,
read only, and a sentence saying the organiser picks the date (`13g`, `13h`). Under _Termíny_
_Bez hlasu_ names who has not voted; a meeting that waits for no date has neither (`14e`), and its
table shows them. Somebody who voted before a date was added is named at that date instead (`14ag`).
_Připomenout_ sends each of those who have not voted, never the organiser, one e-mail with the meeting's link, a guest's a new personal one beside the
invitation's, which keeps holding (`14j`). It goes at most once in 24 hours, the automatic
reminder included, only while voting runs, and to all of them or nobody: when the organiser's 300
e-mails of the day would not cover everyone, a sentence says so in place of the button. A reminder
of which no e-mail was confirmed does not start the 24 hours.

**Cancelling** (`14q`–`14v`): the organiser cancels the meeting from ⋯ at `/m/{key}/cancel`, while
it votes or waits for its date, and once confirmed until its event ends. Nothing asks for a reason,
and a cancelled meeting cannot be brought back. Its dates and votes stay to read, as does the date
it had once one was confirmed. Before a date is confirmed, everybody invited but the organiser gets
one e-mail, whether they voted or not, naming the dates they may free: the date the meeting had, or
every proposed date still to come. A failed e-mail does not stop the cancellation; the organiser
sees the addresses on the meeting's page for 14 days (`14t`). The page then says _Schůzka se nekoná._ to everybody alike
and asks nobody for anything. An edit or an invitation sent from a page drawn before saves and sends
nothing, and says the meeting is cancelled. While a confirmation has no answer (`14k`), the meeting
is not cancelled, since its event could outlive it.

**Cancelling a confirmed meeting** deletes its event from the calendar first and changes the meeting
second. Google Calendar tells everybody the event invites, and the app writes to the guests outside the
domain too (§ Notifications). When somebody had already deleted the event in the calendar, maybe without
telling anybody, the app writes to everybody invited but the organiser. A delete that failed changes nothing, and the dialog says so and can be sent
again (`14r`). When its answer was lost, nobody knows yet whether the event is gone: the meeting
stays confirmed, and the organiser alone reads that on its page (`14s`). The next visit that finds
the event deleted finishes the cancellation, also after the date has passed; an event still there
5 minutes after the attempt means the attempt failed, and the organiser's page says so until they
try again or change the meeting, or the meeting ends. A confirmation without an answer that turns out to have made its
event is cancelled the same way.

**Changing a confirmed date**: the organiser moves a confirmed meeting from ⋯ at `/m/{key}/date` to
another of its proposed dates still to come, until its event ends (`14w`). A date that was not
proposed means cancelling and starting again. The same event moves in the calendar first and the
meeting second, so Google Calendar tells everybody the event invites, and the app writes to the guests
outside the domain too. A change that failed moves neither, and the dialog says so (`14x`). When its answer was lost, the app
looks at the event once: on the new date the change is done, otherwise the dialog says that it is
not known yet. The change can be sent again at once, and the next visit takes the date the calendar
holds. The dialog carries the date the organiser saw: when the event has moved since, nothing is
sent and the dialog comes back with the date that holds now and nothing chosen. Nothing is chosen on
arrival either, since sending writes to everybody invited. With no other date ahead, or while a
cancellation waits for the calendar's answer, ⋯ does not offer it. An event that stands exactly on a
proposed date has that date for the chosen one (_Vybraný termín_), whoever moved it; at any other
time the page says _změněno v kalendáři_. The votes and the dates stay as they were, and the guests'
personal links end with the new date.

The overview at `/` (`11a`) lists the meetings a signed-in user organises or is invited to by
their own address, grouped by their tag for that user: _Čeká na vás_ when it is `waiting`, _Hledá
se termín_ while the meeting is voting or its date is being picked, and _Potvrzené_ once
confirmed; within a group, meetings still voting come before those whose voting ended, each by
the soonest deadline. The panel counts _Čeká na vás_, and so does Portál's card for a member, with the nearest last day of voting among them and never a title (`architecture.md` § Portál). _Proběhlo_ and _Zrušeno_ are in the archive at `/past`
(`11d`) only, the latest first by the day they took place or were cancelled, twenty to a page. A meeting the app cancelled by itself says there why: nobody confirmed a date within 14 days of the last proposed one. One that had a date whose event was deleted does not. A guest's meetings do not show there (`15d`).

## Votes and what stands in for one

A vote is per invitee and per date: **Můžu**, **Když to bude nutné**, **Nemůžu**. It is sent as a
whole (`13a`), with a choice for every date, and can be changed until the meeting leaves Voting; a
vote that leaves a date without a choice is refused, and a date added after it waits for the
invitee's choice (`13f`). Invitees see how the others voted, below their own vote; the organiser can
turn that off for a meeting (`12a`), and then only the organiser sees the votes (`13e`). Turning it
back on is possible only before the first vote, so a vote sent while votes were hidden is never
shown to the others later. In the app a guest's address is the organiser's alone: to every other
invitee, and to whoever comes through the open link, a guest whose name the app does not know yet
stands as _Host_. Once a date is confirmed, everybody on the domain sees the guests' addresses and
answers in the association's calendar (`security.md` § Calendar data).

**With the open link on, the votes are hidden by default**, since anybody may hold the link:
checking it in `12a` unchecks _Pozvaní vidí, jak hlasovali ostatní_ unless the organiser has
touched that box, and turning it on later asks again (`17a`), saying that hiding cannot be undone
once somebody has voted. When the organiser keeps them visible, everybody who comes through the
link sees names and votes.

**Editing while voting** (`14f`–`14h`, `14n`): the organiser changes everything but the invitees
and Meet at `/m/{key}/edit`. Before the first vote that includes the length and the dates. After it
the length and the time of every proposed date are locked, since votes hold for a time: a date is
added, or removed with its votes, and a date at another time is another date. One date still to
come has to remain. One e-mail per save goes to everyone who had voted (the organiser excepted),
listing the added dates and the removed ones with how that person voted. Changing the title,
description, place or deadline sends nothing. A save writes only what the organiser changed in the
form, by the values it was drawn with. With the form open in two tabs, everything the second save
left as it was drawn stays as the first one saved it: the title, description, place, length,
deadline and whether the votes are visible, a date the first added, and a date it removed, which
does not come back. Where both changed the same value, the later save wins. A date is the same one
by its time: a removed date is gone although another tab changed the length meanwhile, and a date
that each tab moved to another time leaves both new dates. When the first vote or the removal of the
last one changed what is locked while the form stood open and the organiser changed the length or a
date, or when they ask to show votes that somebody has sent while they were hidden, nothing is
saved. A form that was not saved comes back over the meeting as it is now, with everything typed
that still applies. When voting ended meanwhile, a changed form comes back as typed while voting can
be extended (`14g`); once it cannot, or a date is confirmed, the page shows what was not saved as
text. Where nothing typed is worth keeping, the meeting's page opens and a toast says what happened.
An edit that came too late, or waits for a confirmation to settle, calls changes unsaved only when
the organiser made some, an emptied text included; what another tab has changed since does not count
as theirs.

**Changing a confirmed meeting's title, description and place** (`14z`, `14aa`, `14ab`): once a date is confirmed, the
organiser changes these three from ⋯ at `/m/{key}/details`, until the event ends. The date stands
over the form as text, with a link to _Změnit termín…_ while another proposed date is left (§ Meeting
states), and nobody is invited there. The same event changes in the calendar
first and the meeting second, so Google Calendar tells everybody the event invites, and the app writes to the guests
outside the domain when the place changed; the form says so before it is saved. Only the fields the
organiser changed are sent. A save without a change leaves the calendar alone and tells nobody, and
a text that another tab saved, or that somebody who manages the calendar rewrote there, stays unless
the organiser typed over it. A save that failed changes neither, and the form comes back as typed and
can be sent again. When its answer was lost, the app looks at the event once: with the change in it
the meeting is saved, with another change in it the app tries again, otherwise the form says that it is
not known yet, and the next visit that finds
the change in the event takes it. While a cancellation waits for the calendar's answer, ⋯ does not
offer the form and a save is refused with everything typed kept. Once the event was deleted, or the
meeting cancelled or over, nothing is saved and the page shows what was typed as text, or,
where there is nothing to show, the meeting's page opens. From the confirmation on, the calendar is
the source of the date and Schůzky of the texts: a text rewritten in the calendar does not come back.

**Inviting more people** (`14l`, `14m`): while voting, the organiser invites people and groups at
`/m/{key}/invite`, up to the meeting's 60, as long as they may still create meetings. Only those new
to the meeting get an invitation, with the dates and the deadline as they are now; whoever is
invited already is skipped, which is no error. A selection of nothing but empty groups is refused at
the field. A selection that does not fit into the 60, or into the organiser's e-mails of the day, is
refused whole, a group never invited in part.

**While a confirmation has no answer** (`14k`), neither an edit nor an invitation is saved: the
event may exist, and its retry would otherwise invite people to a date the edit had removed. The app
asks the calendar first; when the event exists the meeting is confirmed, and five minutes after the
attempt a missing event no longer holds anything.

Before a domain user votes, the overview shows what their calendar says at every date ahead:
**volno** or **obsazeno**, and **nevíme** when it is not shared or does not answer. It is an
estimate, never counted as a vote: it ends once the vote is sent, and in every state other than
_Hlasuje se_ and _Vyberte termín_. A guest who has not voted shows **nevíme**. A note under the
overview says what the words mean, and says so when a calendar did not answer.

The vote form says the same of the voter's own calendar beside each date (_váš kalendář: volno_), and
_Vyplnit podle kalendáře_ chooses _Můžu_ where they are free and _Nemůžu_ where they are busy. It
only fills the form in; the vote is sent as ever. When nothing is known of the voter's calendar, the
form says nothing of it and has no button; a date it does not know beside dates it does says
_váš kalendář: nevíme_ and keeps its choice.

While an organiser creates or edits a meeting, each date they propose shows how many of the invitees
are _volno_, _obsazeno_ and _nevíme_ then, the organiser among them, and who is busy. A guest counts
as _nevíme_. The numbers follow the dates, the length and the invitees as the form changes; they only
advise, and a meeting is saved with or without them.

**Who sees the calendar estimate** (review finding P-04): the organiser and invitees with a
domain account, who could read the same free/busy in Google Calendar anyway. A guest sees a
domain user who has not voted as _bez hlasu_, because Workspace shares free/busy only inside
the domain and the app must not widen that. What counts is how the viewer came in: a visitor of the
open link and anybody on a personal link see no estimate either. While the organiser hides the votes,
the others' estimates are hidden with them and a voter sees only their own.

_Nejvíc Můžu_ marks the date with the most _Můžu_; ties go to fewer _Nemůžu_, then more _Když to
bude nutné_. Dates still equal after that are all marked: the app advises, the organiser picks.
Nothing is marked while no date has a single _Můžu_.

The organiser's _Termíny_ are ordered by the same rule, then by time, with the dates that have begun
last. A calendar estimate enters neither the order nor the counts. An invitee is not given that
order, since it would stand over their own vote and advise them which date to join.

## Notifications

| Event                                                                           | To                               | Channel                                            | Sender                                                 |
| ------------------------------------------------------------------------------- | -------------------------------- | -------------------------------------------------- | ------------------------------------------------------ |
| Meeting created                                                                 | every invitee but the organiser  | e-mail from the app (`10b`)                        | the mail service of `schuzky@`, Reply-To the organiser |
| Invitee added later                                                             | that invitee                     | e-mail from the app                                | same                                                   |
| Date added or removed while voting                                              | invitees who already voted       | e-mail from the app                                | same                                                   |
| One day before the voting deadline, at 8:00                                     | invitees who have not voted      | e-mail from the app                                | same                                                   |
| _Připomenout_ by the organiser (once in 24 hours, `14j`)                        | invitees who have not voted      | e-mail from the app                                | same                                                   |
| Voting deadline passed, no date chosen, at 8:00                                 | the organiser, then every 2 days | e-mail from the app                                | same mail service, no Reply-To                         |
| The meeting will be cancelled the next night, at 8:00                           | the organiser, once              | e-mail from the app                                | same mail service, no Reply-To                         |
| Date confirmed, meeting changed or cancelled after that                         | every invitee                    | Google Calendar invitation / update / cancellation | Google, from `schuzky@`                                |
| Date confirmed, also again after its event was deleted (`14ah`)                 | every guest outside the domain   | e-mail from the app                                | the mail service of `schuzky@`, Reply-To the organiser |
| The confirmed date changed, also by hand in the calendar, or the place (`14ai`) | every guest outside the domain   | e-mail from the app                                | same                                                   |
| The confirmed date fell: its event was deleted in the calendar (`14aj`)         | every guest outside the domain   | e-mail from the app                                | same                                                   |
| Confirmed meeting cancelled (`14u`)                                             | every guest outside the domain   | e-mail from the app                                | same                                                   |
| Meeting cancelled before confirmation, or its event gone before                 | every invitee but the organiser  | e-mail from the app                                | same                                                   |
| Personal link requested again (`10c`)                                           | that address, if invited         | e-mail from the app                                | same                                                   |
| A visitor sends the open link's form (`17c`, `17f`)                             | the address the visitor typed    | e-mail from the app, carrying nothing typed        | same, on the open link's own budget                    |

Every e-mail from the app carries the head from the design system (logo 36 px), the meeting
title and a single button. Replies go to the organiser (`Reply-To`), never to a mailbox nobody
reads; the two e-mails to the organiser say nothing of a reply.

**Google's own e-mails come from `schuzky@` too**, since the events stand in that account's calendar,
and they are not promised to everybody. Somebody who uses Google Calendar may get the event straight
into it with no e-mail, and hears of a change or a cancellation by e-mail only when their own
calendar is set so (`google-workspace.md` § Calendar events). An event in a calendar picked earlier
keeps that calendar's sender.

**So the app writes to guests outside the domain itself** (log 0254), with their personal link, and a
guest whom Google e-mails too gets two: the app cannot learn whom Google reached. People on the domain
get Google's alone. Each e-mail says how the meeting stands against what that guest heard last. Changes
that meet before it leaves make one e-mail, a change taken back before then makes none, and neither does
a new title or description alone. A guest who was never told a date gets the confirmed one, whatever the
change was, or the news that it no longer holds. Nothing is sent once the event has ended. The e-mails leave after the organiser's action, in
the background after a visit that found the change in the calendar, and otherwise at night. One that
failed is not repeated: the organiser sees its address on the meeting's page (`14al`) until a newer
e-mail leaves for that person, the event ends or, after a cancellation, 14 days pass. Somebody added to
the event by hand in Google Calendar is no invitee, so the app does not write to them.

**What the app sends by itself** goes out in the morning (`architecture.md` § Background jobs).
Somebody who voted and lacks a choice at a date added later is not reminded: the e-mail about the
change told them. The organiser is asked to choose a date only while a proposed one is still to
come. After that there is nothing to choose, so the next e-mail is the warning, 14 days after the
last proposed date. The cancellation that follows e-mails nobody: every date has long passed and
there is none to free.

## The account on the domain — Žádosti

Requesting an account is **not part of Schůzky** (decided 23 Nov 2026). It is
[Žádosti](../../zadosti/docs/product.md) (`apps/zadosti`), for the members whose account was not created on
admission and for the editors-in-chief. Schůzky is the only app that links to it (`13b`, `15e`),
and asks it whether a request from an address is pending, to swap the nudge for the request's
status (`13d`).

**Who sees it.** A guest on the page their personal link opens, while voting, while the organiser
picks the date and once the date is confirmed, as the last thing above the others' votes. A cancelled
meeting has neither. A visitor of the open link has only typed an address, so the app neither shows
them the nudge nor asks Žádosti about it; somebody signed in on the domain has an account and sees
neither, also on a personal link sent to the address they had before it.

| The request when the page opens          | _Teď ne_ | In the nudge's place |
| ---------------------------------------- | -------- | -------------------- |
| waits                                    | either   | the request's status |
| does not wait, or Žádosti did not answer | no       | the nudge            |
| does not wait, or Žádosti did not answer | yes      | nothing              |

_Teď ne_ puts the nudge away in that one meeting, for good; the next meeting has it again. It
disappears at once, without loading the page, so a vote made and not sent stays. Žádosti opens in a new
tab for the same reason. The account the nudge is for opens later meetings the person is invited to
by the new address; this one stays with the personal link (§ Not in the first version).

What Schůzky needs from it, all in Žádosti's design ([its canvas](https://claude.ai/artifact/AgzM5UUeghPpCXgRmjHNe5), page 30):

- a public entry URL that takes no personal data in the query string;
- its own e-mail verification (Schůzky does not vouch for a guest's address);
- a signed server-to-server call `pending request for <address>? → yes, since <date> / no`, in its
  first version; the date is what `13d` shows;
- in a version after the first, the first sign-in on the new account offers to take over the
  meetings of the old address (`15d`), which stays in Schůzky because only Schůzky knows those
  meetings.

## Not in the first version

Each with the limit it leaves:

- **Taking over a guest's meetings** (`15d`). A guest who gets an account keeps voting through
  the personal link in running meetings, which do not show in their overview (`11a`); if an
  organiser later invites a group the new account belongs to, the person is in the meeting twice,
  as the guest and as the domain user.
- **Co-organisers** (`P-08`). When the organiser is away, nobody picks the date; the meeting is
  cancelled 14 days after its last proposed date, which only tidies up after the dates have
  passed.
- **The organiser's own calendar** (`14d`, #1357, not needed). Every confirmed date goes to the association's
  calendar, where everybody on the domain sees the event. The organiser is among its guests, so
  Google invites them too, and in their own calendar they see the other guests and their answers
  (tried, #1450). In a meeting that had an open link the guest list is hidden from guests, so they see
  the answers in the association's calendar instead.

## Rules that are easy to forget

- **Time zone.** Every date is Europe/Prague. The zone is named only where somebody votes, since
  they may be abroad: an e-mail that asks for a vote names it at each date to vote on,
  _18:00–19:30 SEČ_, in summer _SELČ_, and the vote form says it once above its dates, _Časy v SEČ_,
  or at each time when the dates lie on both sides of a clock change (`13a`, `13k`). The zone comes
  from the start of each date. Every other screen shows the times without one.
- **One length per meeting.** All proposed dates have the same duration (`12a`).
- **The organiser is an invitee** and votes like everybody else.
- **Groups expand when invited.** Later changes in the group do not change the invitees. Only a group
  whose members the whole domain may see can be invited, and only once an administrator listed it in
  Settings › _Skupiny k pozvání_ (`16a`); the people of any other are invited one by one.
- **An address on the domain has to be somebody.** One the directory does not know is refused at the
  field: an invitation to it would reach nobody who can vote (`architecture.md` § An organiser
  creates a meeting).
- **Nothing is lost silently.** A date removed while voting takes its votes with it, and the
  people who voted for it are told.
- **Settings remembers its changes.** Who added or removed an administrator or a group, picked another
  calendar or connected the account, and when, is on _Změny Nastavení_ (`16k`), a page the last section of
  Settings leads to. Only an administrator reads it and nothing deletes it. A calendar
  renamed in Google is said under the change that picked it. A change of a meeting is not there.
- **Retention.** A past or cancelled meeting, its votes and its guests' names are deleted
  12 months after it ended or was cancelled. A past meeting's event stays in the association's
  calendar as its record of when it met and whom from the domain it invited: its guests from outside
  the domain and its description leave it first, with no e-mail to anybody. A guest's name remembered
  for later meetings goes with the last meeting that used it. Nobody deletes a meeting sooner, an
  administrator neither: a test meeting stays _Zrušeno_ in the archive (`11d`) of the people it
  invited, and nobody else sees it. Deleting one at once would give administrators a way into
  meetings that are not theirs, which they do not have, for an occasion that comes once.
