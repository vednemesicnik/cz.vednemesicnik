# Product

What Publikace does, for whom, and the rules every screen follows. The screens are in the
design canvas ([design-project.md](design-project.md)). Anchors such as `12a` point to it, and
the canvas's `01 Stavy a souhlasy` is the source of truth for every status tag. How it is built:
[architecture.md](architecture.md). What it protects: [security.md](security.md). Where design,
product and code disagree today: [review-2026-11-24.md](review-2026-11-24.md).

## Purpose

Vedneměsíčník is a student magazine. An issue gathers articles from the editorial board and
artworks from their providers, and each text and each artwork needs a written consent before it
goes to print. Until now, Apps Script web pages and jobs did this over the Registr and the
Evidence sheets, and the editors-in-chief watched the sheets to see where things stood.

Publikace replaces those pages with one app, `publikace.vednemesicnik.cz`. There:

- the editors-in-chief create an issue and its artwork groups, and send out their links;
- they see every article and artwork of the issue on one screen;
- they decide the replies that were not exactly „Souhlasím“;
- the proofreaders take their texts;
- the editors-in-chief keep the roster of the newsroom, in place of its sheet, and decide who of
  those that sent something joins it.

Writing stays in the Google Doc, a consent stays an e-mail reply, and the print folder stays a
Drive folder.

## People

| Who                        | How they get in                                                                                              | What they can do                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Editor-in-chief**        | Google sign-in, an account on `AUTHORIZED_DOMAIN` named in Přístup or in a Google group listed there         | everything on `/`, `/issues/…`, `/review`, `/settings`, creating an issue's artwork groups (`12e`) included; on `/newsroom` add and edit a person, mark them as in or outside the newsroom (`16a`), decide the proposals (`16l`) and answer the activity question for somebody (`18a`); on `/proofreading` cancel any take and mark a final version for any article (`00b`) |
| **Administrator**          | an editor-in-chief whose named account carries the flag, never a group; the first from `INITIAL_ADMIN_EMAIL` | the above, plus change Přístup and the proofreaders' address (`14a`, `14f`, `03` rows 26 and 58), manage the newsroom's roles (`17a`) and take a person off the roster (`16i`)                                                                                                                                                                                              |
| **Proofreader**            | Google sign-in; the address in Nastavení › Korektura, or a member of that group                              | only `/proofreading`, across every open issue: take a text, cancel their own take, mark the final version of their own take (`15a`, `10d`)                                                                                                                                                                                                                                  |
| **Editorial board member** | the issue's link `/l/{key}/article`, no sign-in                                                              | create an article in that one issue (`20a`)                                                                                                                                                                                                                                                                                                                                 |
| **Author**                 | the welcome e-mail: the Doc's link and the article's artworks link                                           | write in the Doc (the link is the right to edit it), upload artworks to their article, consent to the final version by replying „Souhlasím“ (`20d`, `20f`)                                                                                                                                                                                                                  |
| **Artwork provider**       | an article's or an artwork group's link `/l/{key}/artworks`, no sign-in                                      | upload artworks to that one article or group and consent by replying „Souhlasím“ (`21a`, `21c`)                                                                                                                                                                                                                                                                             |
| **Graphic designer**       | the issue's `_Podklady_pro_tisk` folder, shared by its link                                                  | take the approved texts and artworks; never uses the app (`12t`)                                                                                                                                                                                                                                                                                                            |

A person may be both an editor-in-chief and a proofreader, and then has both sets of rights. Only
a proofreader takes a text: an editor-in-chief who is not one can cancel a take, not make one.

Two Google accounts work for the app, and neither is a person:

- **`publikace.app@vednemesicnik.cz`** creates the folders and Docs, writes the record and runs
  the background jobs. It is a Content manager of the shared drive _Publikace_.
- **`publikace@vednemesicnik.cz`** is a mailbox. It sends every e-mail and receives the replies
  through its own scripts, and the app never holds its credentials.

## The journey

```mermaid
flowchart TB
  subgraph Editors["Editors-in-chief"]
    I["Create the issue<br/>11d"] --> L["Share the newsroom link<br/>02b"]
    H["Hand over to proofreading<br/>12k"]
    G2["Create an artwork group<br/>and send its link · 12e"]
    R["Decide a reply<br/>13a"]
    C["Close the issue<br/>12g"]
  end
  subgraph Board["Editorial board, authors, providers"]
    A["Create the article<br/>20a"] --> W["Welcome e-mail with the Doc<br/>and the artworks link · 20d"]
    W --> D["Write in the Doc"]
    W --> U["Upload artworks<br/>21a"]
    U --> Q["Consent request with licences<br/>21c"]
  end
  subgraph Proof["Proofreaders"]
    G["Morning digest<br/>12n"] --> T["Take the text<br/>15d"]
    T --> F["Mark the final version<br/>15f"]
  end
  subgraph Jobs["Background jobs"]
    J1["Send the final version<br/>to every author · 20f"]
    J2["Read the replies,<br/>archive the consents"]
    J3["Fill the print folder<br/>12t"]
  end
  L --> A
  G2 --> U
  D --> H
  H --> G
  F --> J1
  J1 --> J2
  Q --> J2
  J2 -- "not exactly „Souhlasím“" --> R
  R -- "Je to souhlas" --> J2
  J2 -- "approved" --> J3
  J3 --> C
```

The steps that happen outside the app are drawn too: the author tells the editors that a text is
written, and a provider usually hears of the link through a messenger, not from the app.

## States

The tags are the words the app shows, in the list, in the detail and in the queues. How each tag
is stored is in [architecture.md](architecture.md#lifecycles).

### Article

One tag per article. Where several apply, the first in this order wins: _Chyba_, _Upraveno po
schválení_, _Ke kontrole_, _Schváleno_, _K souhlasu_, _Korektura_, _Dopsáno_, _Píše se_ (`01a`).
This is an order of precedence, not a path.

```mermaid
stateDiagram-v2
  state "Píše se" as writing
  state "Dopsáno" as handedOver
  state "Korektura" as proofreading
  state "K souhlasu" as consent
  state "Ke kontrole" as review
  state "Schváleno" as approved
  state "Upraveno po schválení" as revised
  state "Chyba" as error

  [*] --> writing: article link form, 20
  writing --> handedOver: Předat ke korektuře, 12k
  handedOver --> writing: Zrušit předání
  writing --> proofreading: Vzít si korekturu, 15d
  handedOver --> proofreading: Vzít si korekturu
  proofreading --> handedOver: Zrušit korekturu
  proofreading --> consent: Označit finální verzi, 15f
  consent --> proofreading: Zrušit finální verzi, until the job takes it
  consent --> review: a reply that is not „Souhlasím“
  review --> consent: Je to souhlas, or an answer, 13
  consent --> approved: every author agreed and was archived
  consent --> error: request not confirmed, or archive failed
  error --> consent: Poslat žádost znovu, 12b
  approved --> revised: the Doc's text changed after its PDF
  revised --> consent: Označit novou verzi, 12q
  consent --> consent: Označit novou finální verzi, 12r
```

A cancelled take returns the article to _Dopsáno_ if it was handed over, otherwise to _Píše se_.

**No final version is marked, the first or a later one, while its Doc has an open suggestion**, one of
formatting included. The PDF the authors agree to prints the suggestion and the text in the print folder
leaves it out, so the two would not have the same words. The app does not decide about the suggestion:
the dialog says to ask the editor or the author to accept or reject it in the Doc, and that whoever marks
decides only what is theirs to decide, and nothing is stored.

**A suggestion made after the approval changes nothing until somebody accepts it.** The article stays
_Schváleno_, open or rejected as the suggestion may be, and the print folder gets the text without it. An accepted
one and any other edit, of formatting too, make it _Upraveno po schválení_, and once the app has found the
edit, it stays so even when somebody takes it back: only a new version has the authors' approval again. Where the app cannot tell
a suggestion from an edit, as in a Doc with a picture, it takes it for an edit.

**A text reaches the print folder only once it is known to be the approved one.** Usually that is the first fill
after the approval. The text of a Doc the app cannot compare, as one with a picture, comes one fill later, since Drive
may show an edit only minutes after it was made.

The name can be corrected until the final version (`12x`). The authors can be corrected until the
final version, and after it only an author who has not agreed, whose request is then sent again
under a new key (`12y`). A new or corrected address gets the welcome e-mail; an address that
disappears gets nothing, and whoever already had the link can still edit the Doc.

An article in _Píše se_ or _Dopsáno_ with no batch that is not discarded can be removed (`12z`). A
removed article has no tag and appears nowhere.

### Artwork batch

One upload is one batch: one _Odeslat díla_, one consent request and one tag shared by all its
artworks (`01b`).

```mermaid
stateDiagram-v2
  state "U poskytovatele" as provider
  state "Ke kontrole" as review
  state "Schváleno" as approved
  state "Chyba" as error

  [*] --> provider: Odeslat díla, the Mailer confirmed the request
  [*] --> error: the Mailer did not confirm it
  error --> provider: Poslat znovu, from the page or 12o
  provider --> review: a reply that is not „Souhlasím“
  review --> provider: an answer from the queue, 13d
  review --> approved: Je to souhlas, then the job archives
  provider --> approved: „Souhlasím“, archived by the job
  error --> [*]: Zahodit dávku, 12o
  provider --> [*]: Zahodit dávku, 12o
  review --> [*]: Zahodit dávku, 12o
```

A discarded batch keeps its row, and every reply to it, even „Souhlasím“, goes to _Ke kontrole_
(`13g`), unless its article or group is removed. The app then reads no reply to it, and the
conversation stays in `publikace@` (`12z`). A batch approved, or with a consent recorded by _Je
to souhlas_, cannot be discarded.

### Artwork group

An image that goes with several texts belongs to no single article, so it goes to an artwork group
(`12e`). The magazine illustrates no cover and no back page, so a group holds nothing else. It has no state of its own: it exists once it is created, with its folder
and its link, and its batches go through the states above, as an article's do. Only the
editors-in-chief create one, and two groups of one issue never share a name (`03` rows 6 and 7).
Its name and note can be corrected (`12f`), and a group with no batch that is not discarded can be
removed (`12f`): binned, its row kept, its link gone, and its name free again. In an open issue its
link can be replaced by a new one (`02g`): the old one stops at once, and the batches already sent
keep their requests and their replies. Its note for the designer reaches the print folder with its
artworks.

### Issue

```mermaid
stateDiagram-v2
  state "Nedokončené" as unfinished
  state "Aktivní" as active
  state "Uzavřené" as closed
  [*] --> unfinished: Drive stopped after the issue folder
  [*] --> active: all three folders created
  unfinished --> active: Dokončit vydání, 12i
  active --> closed: Uzavřít vydání, 12g
  closed --> active: Znovu otevřít, 12h
```

When Drive fails at the issue folder itself, nothing is kept: the row goes in the same request and
the name is free again (`03` row 29). Closing only changes the state. The links stop working, the
jobs skip the issue, and nothing changes on Drive, sharing included (`12g`, cz.vednemesicnik.publikace#120).

An _Aktivní_ or _Nedokončené_ issue can be renamed (`12v`), and its old address answers 404. An
issue with no article and no group can be removed in any state (`12w`), and its name is free
again.

## Rules every screen follows

- **The app's database is the truth.** Drive holds the files and Gmail holds the proof of
  consent. The Registr and each Evidence are a record the app writes and nobody reads back
  (`00d`). A screen therefore shows no load time and has no _Obnovit z Disku_.
- **All or nothing.** Every action that creates files either finishes or puts what that attempt
  made into the shared drive's bin, found by the IDs it stored and the attempt's key on each file
  (`03` row 43). Creating an issue is the only action that is finished later instead
  (_Nedokončené_).
- **Nothing is deleted for good.** The app only bins, and never touches what a person made or
  moved. It never recreates a folder somebody removed. It marks the folder missing, shows it
  (`12j`), and a link page that needs it accepts nothing once the app has found it missing, and
  never sends into it: a folder found standing is trusted for five minutes, one found missing is
  asked about again every time, and creating an article or sending a batch always asks. The one
  exception is a person taken off the roster on their request (`16i`,
  [security.md](security.md#personal-data)).
- **A name on the roster is what a reader sees of it.** An invisible character pasted along with it,
  such as a zero-width space, is left out when the name is saved, from the form or from an enrolment,
  and is ignored wherever names are searched or compared, on the web too. So is one in a role's name
  or heading. The few invisible characters some scripts spell a name with are kept.
- **An e-mail address on the roster belongs to one person only**, in the newsroom or outside it. Whoever
  adds or edits a person with an address somebody else has is told whose it is and led to them (`16g`):
  it is the same person, a typing error, or an address to take off the other record first. The app
  cannot tell which, so it never moves an address by itself. Two people of one name without any address
  are refused too, since nothing would tell them apart.
- **Nobody leaves the roster by leaving the newsroom.** Whoever stops is marked as outside it and
  stays, so that a return changes one state (`16h`). The roster gives nobody access to the app and
  sends nothing: signing in is decided in Přístup alone.
- **The roster has no copy on Drive.** The editors-in-chief read it in the app and everybody else on
  the web's page. A file would show addresses to every member of the shared drive and keep an erased
  person in its version history.
- **The web's authors follow the roster.** The web takes over the names, the roles and who is in the
  newsroom within an hour, and nobody corrects them there. An address never goes with them. The web's
  page of the newsroom, `/editorial-board`, shows from it the names of those in the newsroom under
  each of their roles, so whoever has no role is not on it, and the roster's screens say so where it
  matters (`16a`, `16e`–`16i`).
- **Whoever sends something is proposed when it came after the roster's last word about them, and
  never added.** An address of an article's author or an artwork provider is one proposal on
  `/newsroom` for twelve months from what came (`16l`), and the panel counts the proposals beside
  _Redakce_. When nobody on the roster has the address, it proposes a new person. When
  somebody outside the newsroom has it, a contribution from after the day they left proposes their
  return (`16t`), and any contribution of the twelve months where the day is not known. What they sent before leaving proposes nobody, and neither does an address
  somebody in the newsroom has. An article proposes the writer's role, _Redaktorka/redaktor_ until an administrator
  renames it; artworks propose none, since an upload cannot tell an illustrator from a photographer or from somebody who only sends
  them. An editor-in-chief puts whoever returns back in the newsroom with the roles they had (`16t`), adds a new person, which puts the name on the web
  (`16p`), adds the address
  to somebody already on the roster, which changes nothing else (`16q`), or dismisses the proposal
  (`16r`). Without that decision nobody gets on the roster or on the web, and nobody is told of a
  proposal, the person proposed included.
- **A dismissal holds for a year and for what it was made about.** Dismissed for an article, the
  address is not proposed for another article for twelve months, but artworks propose it again. A
  return is dismissed the same way, and a dismissal from before the person left does not count for it.
- **Being taken off the roster on request covers what was sent before it.** Nothing older proposes the
  person again, from an address of their record or from another one under the same name, unless
  somebody else on the roster has that name or that other address. What they send later proposes them
  as a new person, since coming back is their own decision, and no screen says that they were once
  erased. An older contribution from another address under another name, or under one that somebody
  else on the roster has, still proposes them and is dismissed by hand, and so does an older article
  whose author's address is corrected after the erasure. What an editor-in-chief had dismissed of an address the erased person had is
  forgotten with the record; a dismissal of any other address holds on.
- **An enrolment accepted in Žádosti lands on the roster.** The editors-in-chief decide it there and
  say whether it is somebody new, somebody who comes back or somebody in the newsroom already, and with
  which roles; Publikace writes it and nobody confirms it a second time. The person gets the roles and
  the address they do not have, and nothing is taken from them. When somebody has the address already,
  only they can be accepted, whatever their name. Accepted twice by mistake, it is written once.
- **Whether somebody is still in the newsroom is asked twice a year, and a link takes the answer.** The
  rounds begin on 1 March and on 1 September, the first one on 1 September 2027; nobody has two open at once,
  and one whose ladder was over without a drop starts again as the next one. The person asked has a page
  (`22a`–`22f`) and the e-mails (`22g`–`22j`), the editors-in-chief have _Kdo pokračuje_ (`18a`–`18f`).
  - The question goes in March and in September, at 9:00, to everybody in the newsroom who has an address
    and is not active, those accepted in Žádosti included. One the mail service did not confirm goes
    again every day, in a later month too, until it does or the next round begins. Whoever is left without an address, or has
    only ones the mail service refuses, is neither asked nor dropped.
  - From the day the question was confirmed as sent, reminders follow after 28 and 56 days, a final
    warning after 77 and the drop after 84. After an outage only the latest e-mail due goes.
  - **Nobody is dropped without the final warning**, confirmed as sent at least seven days before to an
    address the person still has. Without one the warning goes and the drop waits for it. Counted from
    the last one confirmed, so nobody is dropped before the day a warning they got names.
  - A contribution, an answer, an acceptance or a change of state by an editor ends the round, and no
    more of its e-mails go.
  - Whoever is dropped is outside the newsroom from that day, with the day before as their last one, gets
    a notice and can come back by its link for 30 days. Once they are over, no more notices go, not even
    to an address changed since. Something they send on the day of the drop or
    later proposes their return.
  - Only the final warning says what happens without an answer: earlier it would read as a threat. No
    e-mail says that the person is, or is not, _v redakci_, and none takes a plain reply for an answer:
    it reaches the newsroom, where somebody has to enter it on _Kdo pokračuje_.
  - The page asks whether the person wants to go on with Vedneměsíčník, never whether they are _v redakci_:
    a proofreader or an illustrator need not see themselves there. To them, whoever is in the newsroom
    is part of the magazine's _tým_. It greets them, says why the magazine asks and thanks for the answer.
  - Opening the link changes nothing, the button does. Each link carries one answer for one person,
    whose name stands above the question, since an e-mail can be forwarded.
  - _Chci pokračovat_ and _Odcházím_ hold until the person is dropped for not
    answering. Once the round ended otherwise they hold for 84 days from the question, so whoever
    confirmed may still leave.
  - A dropped person comes back by the link in the notice, for 30 days and only while the drop is the
    last change of their state. After that, and after leaving, they write to the newsroom.
  - Whoever leaves is outside the newsroom at once and stays on the roster with the addresses. The page
    speaks of the name on the web only to somebody with a role, since nobody else is there.
- **The editors-in-chief see how everybody stands in the question, and answer for whoever told them.**
  _Kdo pokračuje_ (`/newsroom/activity`) stands under _Redakce_, for every editor-in-chief, since any of them may get the reply.
  - Five filters, each with its count: whose answer is waited for, with the last e-mail and the first
    day outside the newsroom; who cannot be asked, for want of an address or of a confirmation that the
    e-mail left; who goes on; who is outside the newsroom, and until when the link takes them back; and
    who was not asked and why. It opens on the first one, whoever has the least time first.
  - The page tells what is true now: whoever has contributed, left or returned since looks so at once, though the
    job writes the end of the round only the next morning.
  - It shows the round that runs, from its first day, whoever still waits from an earlier one, and whoever
    an earlier one dropped while the link takes them back or its notice has not left. There is no history of rounds. Before the first round it says when that is.
  - _Zapsat, že pokračuje_ ends the person's round as their own _Chci pokračovat_ would, at once and without a
    dialog: no more e-mails go and the next round does not ask them. The toast's _Vrátit_ opens the
    round again, unless their round or state has changed since. Their own _Chci pokračovat_ in the
    meantime changes neither, since the round is answered already. Leaving and returning stay on the roster.
  - From the first final warning confirmed until nobody warned is left waiting, a warning stands over
    the roster in every filter and search (`18f`): how many people, who when they are at most three, and
    the nearest day.
- **Whoever is active is not asked, reminded or dropped.** Active is whoever is in the newsroom and
  - sent an article or artworks since the preparation of the last closed issue began, so whoever
    contributed to that issue or to anything later. The issue is the one closed last before the round,
    within a year; with none such, contributions count for a year back. The day holds for the whole
    round, whatever is closed, reopened or removed meanwhile;
  - or joined, was added, returned or accepted in Žádosti within the year before the round, or later;
  - or answered _Chci pokračovat_ in this round or the one before it. Whoever only ever answers,
    as those who send no articles do, is so asked once a year.
- **One address is one proposal.** Two people who send from one address are one card with both names.
  Whoever is added gets the address, which then proposes nobody else, so the second is added by hand
  with an address of their own (`16p` says so). A return can bring back only the owner of the address;
  when no contribution carries their name, the card says so and leads to their record, where the name
  is corrected or the address taken off (`16u`).
- **The newsroom's roles are kept in Publikace.** An administrator adds a role, renames it, changes its
  heading on the web and removes it on `/newsroom/roles` (`17a`–`17d`). The order there is the order
  in which the web's page and every choice of roles show them, and a new one goes last. _Seřadit_ opens
  the order mode (`17b`), where a role moves by _Výš_ and _Níž_, from the keyboard and without script
  too, or is dragged by its grip, and each move is saved at once. A move from an order somebody has
  changed meanwhile is not saved, and the page shows the present one. A renamed role stays with its
  people. A role somebody has, in the newsroom or outside it, is not removed: the page
  names them, so that they get another one first. The web shows a heading only while somebody in the
  newsroom has the role, and more roles may share one. Once the writer's role is removed, an article
  proposes none. Without any role nobody can be added, so nobody is proposed either (`16c`, `16n`).
- **Any editor-in-chief can mend a mistake made in creating something.** What is written wrong is
  corrected; what should not exist is removed: binned on the shared drive, its row kept with the
  time of removal, and not brought back by restoring the folder. A sent e-mail cannot be taken
  back, and what a consent covers is replaced, never changed or removed (`12u`).
- **An e-mail goes only after the action is committed**, because a sent e-mail cannot be taken
  back. A failure after the commit never undoes the article or the batch.
- **The Doc carries only the text.** There is no menu, add-on or link in it. Every step on an
  article (handover, proofreading, final version) happens on the app's screens (`00c`).
- **The link to a Doc is the right to edit it.** The issues folder is shared as _Každý, kdo má
  odkaz · Přispěvatel_ and everything under it inherits that. Neither the app nor a script shares
  a file with a person.
- **A consent is a reply of exactly „Souhlasím“** (`03` row 9), and nothing the sender wrote elsewhere
  in the message may be lost: when that cannot be told, the reply is not a consent. Anything else is
  the editors-in-chief's decision in _Ke kontrole_, where the card shows whole what stands outside a
  quoted e-mail and closes a quote it knows under one line (`13k`). _Souhlas udělen_ is set only by the
  job that archived the conversation, never by a button.
- **A step on a card that changed in the meantime writes nothing.** It answers with what the
  card shows now (`15d`, `15g`).
- **Texts carry only the next step.** An e-mail, a toast or a screen says what the reader needs
  now; later steps announce themselves.

## Limits

| What                               | Limit                                                                                            | Where        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------ | ------------ |
| Issue name                         | 100 characters, unique regardless of case among issues not removed, never `.` or `..` alone      | `11d`        |
| Article                            | name up to 200 characters, 1–10 authors with distinct addresses                                  | `20a`        |
| One newsroom or artworks link      | 30 sends in the last 60 minutes                                                                  | `02a`        |
| Uploads through one artworks link  | 60 files in the last 60 minutes, 15 MB each                                                      | `02a`, `21a` |
| One batch                          | 20 artworks; the request's attachments up to 25 MB                                               | `21c`        |
| Consent requests from one link     | 5 distinct addresses in the last 24 hours                                                        | `03` row 50  |
| E-mails started from any link page | 300 a day for the whole app (`PUBLIC_MAIL_PER_DAY`)                                              | `03` row 50  |
| An answer from _Ke kontrole_       | plain text, up to 5 000 characters                                                               | `13d`        |
| A person on the roster             | a name up to 100 characters, as the web's authors have; one role at least when typed in          | `16e`        |
| The roster's list                  | 20 people a page                                                                                 | `16a`        |
| A role                             | a name and a heading up to 100 characters each, the name unique whatever its case and diacritics | `17c`        |
| A proposal, and its dismissal      | 12 months from the contribution, 12 months from the dismissal                                    | `16l`, `16r` |
| An answer to the activity question | 84 days from the question; a return 30 days from the notice of the drop                          | `22e`        |
| A session                          | 7 days from sign-in, roles re-checked every 10 minutes                                           | `03` row 3   |

The welcome sent after _Upravit autory_ is not counted: a signed-in editor-in-chief sends it, not
a link page (`12y`).

## Old issues and the cutover

Issues created before the app stay on the scripts and the sheets until none of them is open
(`00c`, `03` row 11). The app does not show them, so that no issue has two paths that write it.
The scripts that serve them keep running beside the app's own jobs:
`Approval_Send`, `Artwork_Upload`, `Artwork_Group_Create`, `Designer_Handoff`, `Article_Approve`
and `Comment_Digest`.
The newsroom moves to the app only once the run against the real Drive
([real-drive-round-trip.md](real-drive-round-trip.md)) has passed locally and again in
production.
