# Žádosti

_Žádosti._ — the association's app where people ask it for something, on
`zadosti.vednemesicnik.cz`: an account on the domain `@vednemesicnik.cz`, a confirmation of a
donation for their taxes, a place in the newsroom, or membership of the association. The accounts belong to members of the
association and to the editors-in-chief, who get one whether or not they are members. A new
member gets one on admission without asking; Žádosti is for a member who was missed and for the
editors-in-chief. Schůzky only links to it.

The interface is Czech, because the people using it are. The code is English.

**Status: built, released as Účty (`ucty-v1.0.0`) and renamed Žádosti in #1585, from
`zadosti-v1.0.0` on.** The folder is the package `zadosti`: a Remix 3
app with the public forms and their code step under `/form/account`, `/form/donation`, `/form/enrolment` and `/form/membership`, the
administration of the requests from the root, the status API Schůzky asks and the answer to Portál's question of what waits,
checked in CI by its `zadosti-…` jobs and run locally with `pnpm zadosti:app:dev` from the root. The
host serves it on `zadosti.vednemesicnik.cz`. Beside it are the written design, the pointer to the design canvas
([docs/design-project.md](docs/design-project.md)) and the guide for working in it
([AGENTS.md](AGENTS.md)). The work is the epic
[#1174](https://github.com/vednemesicnik/cz.vednemesicnik/issues/1174); its issues carry the label
`zadosti` and sit on the board [Žádosti (8)](https://github.com/orgs/vednemesicnik/projects/8) and in
the milestone `ucty-v1.0.0`, its first tag. The rename is the first step of the epic
[#1584](https://github.com/vednemesicnik/cz.vednemesicnik/issues/1584): every request of the
association in one app.

## How it will work

| Who                          | How they get in                                        | What they do                                                                                                                                                                                                                                                              |
| ---------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Applicant**                | the public page, no sign-in; a code proves the address | ask for an account, see that a request is already waiting                                                                                                                                                                                                                 |
| **Donor**                    | the public page, no sign-in; a code proves the address | ask for a confirmation of a donation for one year                                                                                                                                                                                                                         |
| **Enrollee**                 | the public page, no sign-in; a code proves the address | ask to join the newsroom                                                                                                                                                                                                                                                  |
| **Applicant for membership** | the public page, no sign-in; a code proves the address | apply for membership with a signed declaration                                                                                                                                                                                                                            |
| **Administrator**            | Google sign-in as the account the deployment names     | see the account requests, create the account in Google's Admin console, mark it done or decline it; set who decides each kind                                                                                                                                             |
| **Decider**                  | Google sign-in, a member of a kind's Google group      | decide that kind's requests: for a donation, find the payment, send the confirmation from `dary@`, mark it as sent; for an enrolment, talk to the person and accept them with their roles, or refuse; for an application for membership, record the admission or close it |

- **Remix 3 on Fly.io**: Node 26 and SQLite, one more host behind the front server, like
  Publikace.
- **The app creates no account.** Creating one takes an administrator of Google Workspace, and the
  estate gives no app that right. The app collects a verified request, proposes the address and
  tells the applicant how it ended.
- **A donation request is deleted once it is decided**, with everything the app holds of the donor.
- **An accepted enrolment is written to the newsroom's roster in Publikace** by a signed call, before
  the app records the decision and mails the person.
- **The address is not the applicant's choice**: `jmeno.prijmeni@vednemesicnik.cz`, with a
  sequence number only when the name is taken.
- **Schůzky only links here** (`?from=schuzky`), with no personal data in the link, and asks, by a
  signed server-to-server call, whether a request from an address is waiting.

The written design: [product](docs/product.md), [architecture](docs/architecture.md) and
[security](docs/security.md).

Fictional data only, as in every vednemesicnik repository: `vednemesicnik.test` for the
association, `external.test` for everybody else.
