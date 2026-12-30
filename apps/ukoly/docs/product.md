# Product

What Úkoly does, for whom, and the rules every screen follows. How it is built:
[architecture.md](architecture.md); what it protects: [security.md](security.md). The screens are
in the design canvas ([design-project.md](design-project.md)); anchors such as `11a` point there.

**Status: describes `ukoly-v1.0.0`** (#1842), designed on 1 and 26 Dec 2026. The words
the app uses are in [copy-context.md](copy-context.md).

## Purpose

The association and its newsroom keep needing things done that belong to no app: find a printer
for the next issue, renew the domain, write the grant report, prepare the stand for an event,
update a guide. Today they are agreed in Slack or at a meeting, and then nobody can see who has
taken one on, whether it has started, or what got done in the end. A thing two people meant to do
gets done twice; a thing everybody thought somebody had taken gets done by nobody.

Úkoly is one place where such a task is written down, where a person **takes it on** (one or
several people, as volunteers), and where everybody in the group sees it move from _K řešení_
through _Rozpracováno_ to _Hotovo_. It takes from Trello the board with its columns, from GitHub's
boards the backlog in an order somebody keeps, and from Jira the record of who did what. It
leaves out everything that tracks more than the state of a task.

## What it is not

- **Not the place to talk.** There are no comments and no mentions: the talk stays in Slack. A
  task can carry a link to the thread, the document or the folder where the work happens
  (decision 3).
- **Not a project-management tool.** No sprints, estimates, time tracking, priorities as fields,
  labels, subtasks, dependencies or reports. The order of the backlog is the priority.
- **Not for the newsroom's issues and texts.** Publikace tracks an issue and its articles; a task
  here may link to it, never copy it.
- **Not for the code.** The apps' own work stays in GitHub issues; the board _Úkoly (3)_ holds
  this app's issues, not the association's tasks.
- **Not public, and not for people without an account on the domain.** Most writers of the
  newsroom have none; a task that needs one of them is taken by somebody on the domain who asks
  them (decision 6).

## People

| Who                       | How they get in                                                   | What they can do                                                                                                                          |
| ------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Anybody on the domain** | Google sign-in, an account on `AUTHORIZED_DOMAIN`                 | see the boards of the groups they are in; with none, a page that says so and names `admin@` on the domain, whom to write to (decision 12) |
| **Member of a board**     | in the Google group the board belongs to                          | add, edit and order tasks, take one on or let it go, move what they solve, cancel                                                         |
| **Solver** (_řešitel_)    | a member who has taken the task on                                | move the task to _Rozpracováno_ and to _Hotovo_                                                                                           |
| **Administrator**         | a named account in Settings, the first from `INITIAL_ADMIN_EMAIL` | the boards and their groups, the administrators; read every board; delete a task; on a board of their own group, also what a member does  |

A person in several groups sees several boards. When a group cannot be checked (the
membership service does not answer), the page shows the boards it could check, says that some may
be missing and offers to try again; it never pretends the person has no board. Technical accounts on the domain (`publikace.app@`,
`web.app@`, `oznameni@`…) are in no board's group and see only the page that says they have none.

## Boards

A **board** (_nástěnka_) is the tasks of one group: _Spolek_ for `vsichni@`, the members of the
association; _Redakce_ for `redakce@`, the editors-in-chief and the association's leadership, whose
own groups it holds. It is also the newsroom's public address, so whoever joins it for the mail sees
the board too. An administrator adds a board in Settings with its name (at most 40 characters), its
short key (`spolek`, used in addresses: at most 40 lower-case letters without diacritics, digits and
hyphens) and the address of its group. The key never changes, since links point at it; the name and
the group can, so a group renamed or replaced in Google needs no new board. One group has at most
one open board, and no two open boards share a name. **A group the membership service does not know
is refused at the field**, at every save, so no board comes to be that nobody could see; one it
stops knowing later is told in the board's row (`20d`). Closing a board is final: it stays read only
with its tasks, for administrators too, and is deleted 3 years later. Its key stays taken until
then, so an old link never opens another board.

**Settings remembers its changes.** Who added, renamed or closed a board, gave it another group, or added
or removed an administrator, and when, is on _Změny Nastavení_, a page the last section of Settings leads
to. Only an administrator reads it, nothing deletes it, and it keeps the name and the group of a board
that is long gone. Žádosti and Fakturace have the same page.

**The group decides who is a member** (decision 1). Nobody is added to a board in the app; a new
member of the association is in `vsichni@` and sees _Spolek_ at the next sign-in, a person who
leaves it stops seeing it within 10 minutes.

A board shows four columns in one row (`11a`): the **backlog** (_Zásobník_), _K řešení_,
_Rozpracováno_ and _Hotovo_. It has:

- the backlog and _K řešení_ in an order the members keep, the top being what matters most;
- in each task on the board: its title, its number, its solvers, its deadline if it has one, and
  whether it is free to take, which nothing on a closed board is;
- on a card, one button at most: the member's own next step (`11b`), to take on a free task, to start
  one of theirs and to finish it. Joining a task somebody else has is on its page;
- a filter to the viewer's own tasks, to the tasks nobody has taken, and to the tasks of one or
  more chosen solvers (`11c`), one of the three at a time. It offers whoever is looking and the people
  who solve a task shown on the board, never the group's members, since the app does not list them;
- _Hotovo_ showing the last 30 days; the board's archive holds every cancelled task at once and
  the done ones older than that, listed by date and searchable by title, each with who had it and how
  its result or the reason begins, and a line for each deleted task, whose reason stands whole, since
  it is nowhere else. The board and its archive are two tabs under one heading, and the foot of
  _Hotovo_ leads to the archive too;
- on a board that shows no task, why: none was added yet, none ever was before it closed, or those
  it had are cancelled, long finished or deleted (`11d`, `11h`).

**A card is dragged on the board** (`12b`): within an ordered column it changes the order, between
columns the state, where the move is allowed; a column that does not take the card says what it takes. A move that asks
something asks it then too. Only a mouse drags it; a finger there scrolls.
**The order mode does what dragging cannot** (`12a`), for a phone, a keyboard and a screen reader: it
orders one column at a time, by a grip and by buttons to the start and one place up or down. It moves
nothing between columns, which the buttons on the task do (decision 15). **A filtered board is not
ordered** (`11c`): hidden cards stand between the ones shown, so it offers no order mode and a drag
only changes the column.

**Moje úkoly** lists, across a person's open boards, the tasks they solve that are not done, the
ones with the nearest deadline first, so a passed one is on top (`16a`). Those without a deadline are
at the end, the started before the ones still in _K řešení_, then by when the person took them on; the
same decides between two of one day. Each has the person's next step, which leads back to the list.
A task they solve on a board whose group they have left is not among them, nor one on a board an
administrator only reads. The panel shows how many there are.

**The overview** at `/` says where to go first (`10d`): the tasks of _Moje úkoly_ the person has
started, in the same order, then the boards of their groups. An open board has the number of its tasks
in _K řešení_, in _Rozpracováno_ and in the backlog, and of the free ones when there are some; what is
done is not counted. A closed board is last, without counts.

## A task

| Field         | Rule                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Number        | per board, from 1, never reused: `spolek #12`                                                                                               |
| Title         | one line, required, at most 120 characters                                                                                                  |
| Description   | plain text, optional, at most 4 000 characters; addresses `https://…` become links                                                          |
| Links         | up to 5, each an `https://` address of at most 2 000 characters with an optional label of at most 80: the Slack thread, the Doc, the folder |
| Deadline      | optional, a day (Europe/Prague) from 2000 on, shown as _do 15. 12._, flagged once it has passed                                             |
| Solvers       | zero or more members of the board, each of whom took it on themselves                                                                       |
| Result        | optional, plain text, at most 1 000 characters, written when finishing: what came of it                                                     |
| Cancel reason | optional, plain text, at most 1 000 characters                                                                                              |
| Who added it  | the member who wrote it, and when                                                                                                           |
| History       | every change of the task and its state, who made it and when; not its moves within a column                                                 |

## States

```mermaid
stateDiagram-v2
  [*] --> Backlog: added
  [*] --> ToDo: added as ready
  Backlog --> ToDo: moved up, or taken on
  ToDo --> Backlog: moved back
  ToDo --> InProgress: a solver starts
  InProgress --> ToDo: a solver stops, or the last solver lets it go or is taken off
  InProgress --> Done: a solver finishes
  Done --> ToDo: reopened
  Backlog --> Cancelled: cancelled
  ToDo --> Cancelled: cancelled
  InProgress --> Cancelled: cancelled
  Cancelled --> Backlog: restored
```

| State      | Shown as       | Means                                              | Who moves it on                      |
| ---------- | -------------- | -------------------------------------------------- | ------------------------------------ |
| Backlog    | _Zásobník_     | written down, not needed yet or not ready          | any member                           |
| ToDo       | _K řešení_     | needed now; free to take, or taken and not started | any member takes it; a solver starts |
| InProgress | _Rozpracováno_ | a solver is working on it                          | a solver                             |
| Done       | _Hotovo_       | a solver says it is done, with an optional result  | any member may reopen it             |
| Cancelled  | _Zrušeno_      | not needed any more, with an optional reason       | any member may restore it            |

**The solvers follow the state.** Moving a task back to the backlog or cancelling it lets every
solver go, since nobody works on a task that is not needed now; the history keeps who had it.
Reopening a done task puts it back in _K řešení_ with its solvers, not started: a solver starts it
again by their own act.

**Taking a task on** (_Vezmu si to_) is a member's own act, as a proofreader takes a text in
Publikace: it adds them to the solvers and, from the backlog, moves the task to _K řešení_.
Several people can take one task, each on their own, and the board shows all of them
(decision 2). **Letting it go** (_Pustím to_) removes only oneself; when the last solver of a
task in _Rozpracováno_ lets it go, the task goes back to _K řešení_, free. **Solvers who have
left** the board's group can be taken off by any member, one or several at once: the app asks the
membership service about each of them at that moment and takes off nobody while one of them is still
in the group, so a volunteer who left in June does not hold a task for good. When a task in
_Rozpracováno_ loses its last solver by it, it goes back to _K řešení_ too. A done or cancelled task is neither taken on nor let go.

A new task goes to the backlog unless its author says it is ready. What comes into a column comes to
its end; what goes back to the backlog, moved back or restored, goes to its top, since it was needed
a moment ago; a drag into the backlog or _K řešení_ puts a task where it is dropped, whichever column
it comes from. A cancelled task cannot be edited until it is restored; a done one can.

**Starting and finishing are a solver's.** A member who is not a solver takes the task on first;
the record of who did the work stays true. Ordering, editing, cancelling, restoring and reopening
are any member's, because a volunteer group has no coordinator to wait for; the history shows who
did each but the ordering, which changes no task (decision 4).

## Rules every screen follows

- **Each person sees only the boards of their groups.** A task's address on another board answers
  as if it did not exist.
- **Nobody is assigned.** A person is a solver only because they took the task on (decision 2).
- **Nothing is lost silently.** A cancelled task is restorable; an edit keeps the previous title,
  description and deadline in the history; the result of a task reopened later and the reason of one restored
  later stay in it too; only an administrator deletes a task, for one added by mistake or carrying
  what must not be there, and the board keeps a line that its number was deleted, by whom and why: the
  reason is required, at most 1 000 characters.
- **A change made meanwhile is never overwritten.** When somebody else changed the task since the
  page was loaded, the change is refused and the page shows the task as it is now, with the text the
  person wrote (`13g`, `15c`). A move made on an order that changed meanwhile is refused the same
  way, and so is a card dragged on the board, which goes back while the board says so (`12b`).
- **The app works without script.** Moving, ordering and filtering are forms and links; dragging,
  a filter that does not reload the board, and a new board's key suggested from its name are what
  script adds on top.
- **Texts carry only the next step.**

## Notifications

None in the first version (decision 5). A task is seen on the board, in _Moje úkoly_, on the overview and as a count
on Portál's dashboard. The app sends no e-mail and posts nothing to Slack.

## Portál

Portál shows Úkoly as a **source**, as it shows Publikace, Žádosti and Schůzky, with two cards for
the signed-in address (decision 13):

- **my tasks**: how many tasks the person solves that are not done and the nearest deadline among
  them, with a link to _Moje úkoly_, the same number that page and the panel show;
- **free tasks**: how many tasks wait free in _K řešení_ on their boards, with a link to the
  overview.

Counts only, no titles. When a board's group cannot be checked, that board is left out of the cards,
and a card that would then say 0 is not shown: while the check does not answer, Portál never says that
nothing waits. A group the check does not know counts as one the person is not in, as on the overview and in _Moje úkoly_.

## The manual

`/manual` says how the app works, for members and for administrators: a static page with screenshots
of fictional data, open without a sign-in, as every app of the association has one. Only the foot of
the panel links to it (`10e`).

## Retention

Tasks are the association's record of what it did. A done or cancelled task, its links and its
history are deleted **3 years** after it was done or cancelled; open tasks are kept while their
board is open, and a closed board goes with every task, an open one too, and every line of a deleted
task 3 years after it was closed. **The changes of Settings are kept for good**, and
so is whoever made one. Any other person is forgotten once nothing kept names them and they have no
session. The tasks carry the names of members of the association and of the editors-in-chief, who work
with it, and what members write into them; nothing about people outside it should go in, and the add
form says so.

## First version

`ukoly-v1.0.0`:

1. sign-in, the boards of a person's groups, Settings with the boards and the administrators;
2. the board: the backlog and the three columns, the filter by solver, adding, editing, ordering by
   buttons and by dragging, taking on, letting go, moving, cancelling and restoring, the history;
3. _Moje úkoly_, the overview and the archive;
4. retention;
5. the two cards in Portál;
6. the manual.

After it: whatever the use shows to be missing, notifications first in line.

## Decisions

Decisions 1 to 11 are of 1 Dec 2026, when the app was designed, 12 to 14 of 26 Dec
and 15 of 27 Dec 2026.

1. **A board belongs to one Google group, and the group decides who is a member.** Turned down:
   members kept in the app, which would be one more list to maintain next to the groups that
   already say who is in the association and who is an editor-in-chief.
2. **A person takes a task on themselves; nobody is assigned.** The work is voluntary, and a name
   on a task should mean that person said yes. Several people may take one task. Turned down:
   assigning somebody else, which would put a person's name on work they never agreed to.
3. **No comments.** The talk stays in Slack, where it is today; a task links to it. The app tracks
   the state of the work, not the conversation about it. Turned down: comments and mentions, which
   would split the talk between two places and bring notifications with them.
4. **Every member may order, edit, cancel, restore and reopen; only a solver starts and
   finishes.** Turned down: a coordinator role per board, which the association does not have and
   which would make volunteers wait for one person.
5. **No e-mail in the first version.** A board of the whole association would mail every member at
   every change. What people miss once they use it decides the first notification (a weekly
   summary of the free tasks is the likeliest). Turned down: a message at every change.
6. **Only accounts on the domain.** The board is the association's own; a writer without an
   account learns of a task from the member who took it on. Turned down: personal links for
   guests, as Schůzky has, which would bring a second kind of identity for a low-stakes list.
7. **Úkoly is its own app, not a section of Portál.** It has its own users (every board's group,
   not the portal's sections), data, rules and release. Portál shows it as a source. Turned down: the
   task board inside the portal, where it was first planned.
8. **The deadline is optional and only shown.** No reminder in the first version (decision 5).
9. **Done and cancelled tasks are kept 3 years.** Long enough to answer _did we already do that
   last year?_ across the editors-in-chief's terms; open tasks stay as long as their board is open.
10. **Finishing may say what came of it.** With no comments, the optional result is where "what
    got done in the end" is written. Turned down: a required result, which would keep small tasks
    from being closed.
11. **Back to the backlog or cancelled lets the solvers go; reopened goes to _K řešení_.** A name
    on a task stays the person's own act (decision 2) also when others move it. Turned down:
    reopening into _Rozpracováno_, which would mark people as working who never said so.
12. **A person without a board is told to write to `admin@` on the domain.** Groups are kept in Google
    Workspace by the domain's administrator, and Portál names the same address in the same place.
    Turned down: an administrator of Úkoly, who can add nobody to a group.
13. **Portál gets two cards, my tasks and free tasks.** Úkoly sends no message, so a free task is
    otherwise seen only by somebody who opens the app. Turned down: my tasks alone, which would leave
    the work nobody has taken as invisible as it is today.
14. **Ordering leaves no line in the history.** It changes no task, only which stands above which, and
    one evening's sorting would bury the lines that say who did what. Turned down: an event for every
    move.
15. **Dragging on the board is the main way to move a card; the order mode only orders.** A second
    place to change the state would repeat the board and the task's page. Turned down: no order mode at
    all, which would leave a phone and a keyboard without a way to say what matters most, and an order
    mode that also moves tasks between the columns.
