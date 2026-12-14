# 0150. Schůzky lists the domain's people and refuses an address that is nobody

- Date: 2026-12-14
- Issues: #1441, #1300, #1298

## Context

Log 0148 settled which groups can be invited. Building the directory left three things open: how
people are searched, whether anything needs the organisation's customer id, and what becomes of an
address on the domain that is neither a person nor a group that can be read. Such an address was
saved as a person and got one invitation nobody could vote through.

Google answers alike for a group that hides its members, for one that does not exist and for a
person's address asked for as a group.

## Outcome

- **People are listed whole and searched in the app** (`people:listDirectoryPeople`), and the list is
  kept in memory for 10 minutes.
- **An address on the domain that is nobody is refused at save**, unless its owner has signed in to
  Schůzky. While the directory does not answer, it is saved as typed.
- **No customer id and no `groups.search`.** Every group is read by its address from the allow-list.
- **A refusal names only what Google said**: the address is no group's, or the group hides its
  members. The app never calls a group closed without that condition.
- **A 403 that names the app's own trouble** (a disabled API, a missing scope) means that the
  directory is unavailable, not that the group is closed, and is reported.

## What follows

- An account Google has not put into the directory yet cannot be invited until it appears there, or
  until its owner signs in once. Organisers who meet this often would be a reason to warn instead.
- Somebody's second address is refused as well: nobody signs in with it.
- A group with a member who cannot be invited, such as the whole domain, is refused with the same
  sentence as a closed one, which is not quite true of it. Nobody has such a group to invite now.
- After the account is connected, the search may leave the groups out for up to a minute.
- A person who left or joined shows in the search up to 10 minutes late.
- The calendar of #1442 and #1443 tells its own 403s apart the same way.
- How the directory is read: [architecture.md](../../apps/schuzky/docs/architecture.md#the-directory).

## Turned down

- **`searchDirectoryPeople`**: it matches only from the start of a word, Google does not say what it
  makes of diacritics, and knowing 60 typed addresses would take 60 calls.
- **Saving an unknown address with a warning**: the invitation would still go to a mailbox nobody
  votes from.
- **Refusing only what is certainly a group**: Google never says that an address is one.
