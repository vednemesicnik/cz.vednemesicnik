# Product

What Úkoly does, for whom, and the rules every screen follows. How it is built:
[architecture.md](architecture.md); what it protects: [security.md](security.md). The screens are
in the design canvas ([design-project.md](design-project.md)); anchors such as `11a` point there.

**Status: draft of 1 Dec 2026**, nothing built. The Czech names of the states and the actions are
working copy until the copywriter has been through them.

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

| Who                         | How they get in                                                   | What they can do                                                                 |
| --------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Anybody on the domain**   | Google sign-in, an account on `AUTHORIZED_DOMAIN`                 | see the boards of the groups they are in; with none, a page that says so         |
| **Member of a board**       | in the Google group the board belongs to                          | add, edit and order tasks, take one on or let it go, move what they solve, cancel |
| **Solver** (_řešitel_)      | a member who has taken the task on                                | move the task to _Rozpracováno_ and to _Hotovo_                                  |
| **Administrator**           | a named account in Settings, the first from `INITIAL_ADMIN_EMAIL` | the boards and their groups, the administrators; read every board; delete a task; on a board of their own group, also what a member does |

A person in several groups sees several boards. When the groups cannot be checked (the
membership service does not answer), the page says so and asks to try again shortly; it never
pretends the person has no board. Technical accounts on the domain (`publikace.app@`,
`web.app@`, `oznameni@`…) are in no board's group and see only the page that says they have none.

## Boards

A **board** (_nástěnka_) is the tasks of one group: _Spolek_ for `vsichni@`, the members of the
association; _Redakce_ for `sefredaktorstvo@`, the editors-in-chief. An administrator adds a board
in Settings with its name, its short key (`spolek`, used in addresses) and the address of its
group. The key never changes, since links point at it; the name and the group can, so a group
renamed or replaced in Google needs no new board. One group has at most one board. Closing a
board is final: it stays read only and is kept with its tasks.

**The group decides who is a member** (decision 1). Nobody is added to a board in the app; a new
member of the association is in `vsichni@` and sees _Spolek_ at the next sign-in, a person who
leaves it stops seeing it within 10 minutes.

A board shows three columns — _K řešení_, _Rozpracováno_, _Hotovo_ — and next to them, or on its
own page, the **backlog** (_Zásobník_). The screens decide how; the product needs:

- the backlog and _K řešení_ in an order the members keep, the top being what matters most;
- in each task on the board: its title, its solvers, its deadline if it has one, and whether it is
  free to take;
- a filter to the tasks nobody has taken, and to the tasks of one or more chosen solvers: any
  member of the board, not only the viewer, with the viewer's own tasks as the quickest choice.
  The board's filters (`11c`) draw only the viewer's own; the screen is drawn again when the
  board is built;
- _Hotovo_ showing the last 30 days; the board's archive holds every cancelled task at once and
  the done ones older than that, listed by date and searchable by title, with a line for each
  deleted task.

**Moje úkoly** lists, across a person's boards, the tasks they solve that are not done, the ones
with the nearest deadline first.

## A task

| Field          | Rule                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------ |
| Number         | per board, from 1, never reused: `spolek #12`                                              |
| Title          | one line, required, at most 120 characters                                                 |
| Description    | plain text, optional, at most 4 000 characters; addresses `https://…` become links         |
| Links          | up to 5, each `https://` with an optional label: the Slack thread, the Doc, the folder     |
| Deadline       | optional, a day (Europe/Prague), shown as _do 15. 12._, flagged once it has passed         |
| Solvers        | zero or more members of the board, each of whom took it on themselves                      |
| Result         | optional, plain text, at most 1 000 characters, written when finishing: what came of it    |
| Cancel reason  | optional, plain text, at most 1 000 characters                                             |
| Who added it   | the member who wrote it, and when                                                          |
| History        | every change, who made it and when                                                         |

## States

```mermaid
stateDiagram-v2
  [*] --> Backlog: added
  [*] --> ToDo: added as ready
  Backlog --> ToDo: moved up, or taken on
  ToDo --> Backlog: moved back
  ToDo --> InProgress: a solver starts
  InProgress --> ToDo: a solver stops, or the last solver lets it go
  InProgress --> Done: a solver finishes
  Done --> ToDo: reopened
  Backlog --> Cancelled: cancelled
  ToDo --> Cancelled: cancelled
  InProgress --> Cancelled: cancelled
  Cancelled --> Backlog: restored
```

| State       | Shown as (working copy) | Means                                                      | Who moves it on                     |
| ----------- | ----------------------- | ---------------------------------------------------------- | ----------------------------------- |
| Backlog     | _Zásobník_              | written down, not needed yet or not ready                  | any member                          |
| ToDo        | _K řešení_              | needed now; free to take, or taken and not started         | any member takes it; a solver starts |
| InProgress  | _Rozpracováno_          | a solver is working on it                                  | a solver                            |
| Done        | _Hotovo_                | a solver says it is done, with an optional result          | any member may reopen it            |
| Cancelled   | _Zrušeno_               | not needed any more, with an optional reason               | any member may restore it           |

**The solvers follow the state.** Moving a task back to the backlog or cancelling it lets every
solver go, since nobody works on a task that is not needed now; the history keeps who had it.
Reopening a done task puts it back in _K řešení_ with its solvers, not started: a solver starts it
again by their own act.

**Taking a task on** (_Vezmu si to_) is a member's own act, as a proofreader takes a text in
Publikace: it adds them to the solvers and, from the backlog, moves the task to _K řešení_.
Several people can take one task, each on their own, and the board shows all of them
(decision 2). **Letting it go** (_Pustím to_) removes only oneself; when the last solver of a
task in _Rozpracováno_ lets it go, the task goes back to _K řešení_, free. **A solver who has
left** the board's group can be taken off by any member: the app asks the membership service
first and refuses while the person is still in the group, so a volunteer who left in June does
not hold a task for good.

A new task goes to the backlog unless its author says it is ready. A task moved back from
_K řešení_ goes to the top of the backlog. A cancelled task cannot be edited until it is
restored; a done one can.

**Starting and finishing are a solver's.** A member who is not a solver takes the task on first;
the record of who did the work stays true. Ordering, editing, cancelling, restoring and reopening
are any member's, because a volunteer group has no coordinator to wait for; the history shows who
did each (decision 4).

## Rules every screen follows

- **Each person sees only the boards of their groups.** A task's address on another board answers
  as if it did not exist.
- **Nobody is assigned.** A person is a solver only because they took the task on (decision 2).
- **Nothing is lost silently.** A cancelled task is restorable; an edit keeps the previous title
  and description in the history; only an administrator deletes a task, for one added by mistake
  or carrying what must not be there, and the board keeps a line that its number was deleted, by
  whom and why.
- **A change made meanwhile is never overwritten.** When somebody else changed the task since the
  page was loaded, the change is refused and the page shows the task as it is now.
- **The board works without script.** Moving and ordering are buttons; dragging is what script adds
  on top.
- **Texts carry only the next step.**

## Notifications

None in the first version (decision 5). A task is seen on the board, in _Moje úkoly_ and, once
Portál is built, on its dashboard. The app sends no e-mail and posts nothing to Slack.

## Portál

Portál's product (1 Dec 2026) planned the task board inside the portal. It is this app instead
(decision 7), and the portal shows it as a **source**, as it shows Žádosti and Schůzky: for the
signed-in address, how many tasks they solve that are not done and the nearest deadline among
them, with a link to _Moje úkoly_; and, as a progress card of the person's boards, how many tasks
wait free in _K řešení_. Counts only, no titles. The query is its own issue once Portál can ask.

## Retention

Tasks are the association's record of what it did. A done or cancelled task, its links and its
history are deleted **3 years** after it was done or cancelled; open tasks are kept while their
board is open, and every task of a closed board goes 3 years after the board was closed. The tasks
carry the names of members of the association and of the editors-in-chief, who work with it, and
what members write into them; nothing about people outside it should go in, and the add form says
so.

## First version

`ukoly-v1.0.0`:

1. sign-in, the boards of a person's groups, Settings with the boards and the administrators;
2. the board: backlog, the three columns, adding, editing, ordering, taking on, letting go,
   moving, cancelling and restoring, the history;
3. _Moje úkoly_ and the archive;
4. retention.

After it: Portál's query, then whatever the use shows to be missing — notifications first in
line.

## Decisions

Decided on 1 Dec 2026, when the app was designed.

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
   not the portal's sections), data, rules and release, and it can be built and used before
   Portál, whose first version waits on several sources. Portál shows it as a source. Turned down: the
   task board inside the portal, as Portál's product of 1 Dec 2026 had it, which also answers that
   document's open question (who adds a task, and deadlines: every member, and optional).
8. **The deadline is optional and only shown.** No reminder in the first version (decision 5).
9. **Done and cancelled tasks are kept 3 years.** Long enough to answer _did we already do that
   last year?_ across the editors-in-chief's terms; open tasks stay as long as they are open.
10. **Finishing may say what came of it.** With no comments, the optional result is where "what
    got done in the end" is written. Turned down: a required result, which would keep small tasks
    from being closed.
11. **Back to the backlog or cancelled lets the solvers go; reopened goes to _K řešení_.** A name
    on a task stays the person's own act (decision 2) also when others move it. Turned down:
    reopening into _Rozpracováno_, which would mark people as working who never said so.
