# 0233. Any Google group of the domain works in an app without being listed first

- Date: 2026-12-29
- Issues: #1959, vednemesicnik/SCRIPT\_\_Auth\_\_Group_Membership#44

## Context

`SCRIPT__Auth__Group_Membership` answered only about the groups in its `allowedGroups`, so a group an
administrator set in an app's Settings worked only after a release of the script. The list was a second
copy of what the apps' Settings hold. The apps' Settings asked people to have the domain's administrator
allow the group (log 0227).

The list protected little: the shared secret is the gate, the service answers about one address in one
group at a time, and the list already held the group of all members.

## Outcome

- **The script keeps no list.** It answers about every group of the domain, a new one at once.
- **An unknown group now means there is no group at that address**: a typing mistake, a deleted or
  renamed group, or an account's address. The service does not tell which, so the apps do not guess.
- **Settings say that and ask for the address to be checked**, in one wording of the server kit,
  `unknownGroupMessage()`. The sentence after it, each app's own, says what holds now, since checking
  the address changes nothing by itself.
- **How the apps treat the answers stays**: a no, an unknown group and an outage are three things, and
  where the note stands and when it is asked is still log 0227.

## What follows

- **A leaked secret now reaches further**: whoever holds it can ask about any group of the domain, one
  address and one group at a time. They still cannot list groups or members, or change anything. The
  remedy is a new secret in the script and in every app that calls it.
- Setting up an app has one step less: its groups only have to exist.
- An account's address set as a group is refused where only a group may stand. Publikace's proofreaders'
  address may be either, so its note starts with a condition and says that an account is fine.

## Turned down

- **Keeping the list and wording the advice better**: the list would still ask for a release of the
  script for each group.
- **Answering a no for a group that does not exist**: Settings could no longer tell a mistake from a
  group the administrator is not in.
