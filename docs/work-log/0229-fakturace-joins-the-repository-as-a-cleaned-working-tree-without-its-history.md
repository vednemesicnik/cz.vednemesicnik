# 0229. Fakturace joins the repository as a cleaned working tree, without its history

- Date: 2026-12-28
- Issues: #1950, #1603, #1602

## Context

Fakturace was written in a private repository, `cz.vednemesicnik.billing`, on the stack the other
Remix apps run on. It could not share their packages, CI or release from there.

Publikace came the same way with its whole history rewritten into its folder
([0087](0087-publikace-joins-as-apps-publikace-with-its-history-and-its-own-tools.md)). Fakturace could
not: this repository is public, the app is about customers and money, and its history was written for a
private repository.

## Outcome

**The files came, the commits did not.** The tree of `dev` at `b8616d5c` was unpacked outside this
repository, cleaned there and copied in as one commit. The old repository was never a remote and none
of its objects were fetched, so nothing of it can be pushed by mistake.

**Its data was made fictional before the first commit, not in review**, because a squash merge does not
hide what a pushed branch held. Addresses went to the two `.test` domains, and what could belong to
somebody by chance cannot any more: a company number fails its check digit, a postcode does not exist,
a phone number is all but zeros. Its references to the old repository's issues became the reasons
themselves.

**It moves onto the shared packages in parts.** This one brought the tools, the checks and Remix 3.4.0,
and left the database, the sign-in and the components as they were.

## What follows

- `git log` and `git blame` on `apps/fakturace` end at the import. The reasons are in its comments and
  documents, and the old repository stays private.
- A test's company number has to stay invalid. One that passes its check digit may belong to a firm.
- [apps/fakturace/docs/architecture.md](../../apps/fakturace/docs/architecture.md) § What is still its
  own says what each later part moves.
- Another app from a private repository comes the same way unless its whole history was fictional.

## Turned down

- **The history rewritten and merged, as Publikace's.** Every commit would have to be searched for a
  name nobody listed, and one that is missed cannot be taken back.
- **`git subtree` or a remote with a squash.** Both fetch the old objects into this repository, where a
  push can carry them.
- **The app brought in only once it stands on the shared packages.** It would be one change nobody can
  review, on a base that moves meanwhile.
