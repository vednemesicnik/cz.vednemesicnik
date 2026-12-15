# 0148. Schůzky invites only groups that show their members to the whole domain

- Date: 2026-12-14
- Issues: #1298, #1300, #1303

## Context

Schůzky reads Google groups as `schuzky.app@`, an ordinary user, through the Cloud Identity Groups
API. Whether that works was left to a test with the real tenant (#1298), with a script under
`admin@` decided on 5 Dec 2026 as the fallback (log 0124).

The test gave neither a yes nor a no. Each group's _Who can view members_ decides: a group open to
the whole organisation is found and its members are listed, nested groups included; one that keeps
its members to itself answers 403 or is not found at all. The groups of the leadership and of the
newsroom, which the issue counted on, are of the second kind.

## Outcome

**Only a group that shows its members to the whole domain can be invited, and the script under
`admin@` is not built.** The app shows an organiser the members of a group, and the invited see each
other, so reading with an administrator's rights would give away a membership the group hides. A
group's own setting is the rule, and Google enforces it.

## What follows

- The people of a closed group are invited one by one, or its setting is opened in the Admin
  console, which shows its members, external addresses included, to everybody on the domain.
- A group with a nested group that cannot be read cannot be invited either: a group is never invited
  in part.
- #1300 builds the directory's adapter on Cloud Identity alone; what the API answers is in
  [google-workspace.md](../../apps/schuzky/docs/google-workspace.md#directory).
- That external members come back in a list is still unproven: no readable group has one. The first
  such group opened to the domain is the time to check it.
- Organisers who miss a closed group often would be a reason to revisit this.

## Turned down

- **A script under `admin@`** that searches and expands any group: it works whatever the settings,
  but shows members a group hides, and adds a script, a deployment and a secret.
- **Opening the closed groups now**: it would show the private addresses of external members to the
  whole domain for the sake of a shortcut. It stays a choice for each group.
- **`schuzky.app@` as a member of each group**: it would reach everything shared with the group.
