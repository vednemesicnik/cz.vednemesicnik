# 0228. The manuals are open to anybody and kept out of search engines

- Date: 2026-12-27
- Issues: #1855

## Context

Publikace, Žádosti, Schůzky and Portál each serve their manual at `/manual` to anybody, and Úkoly
gets one the same way. Only people with an account on the domain use Úkoly, Portál and Publikace, so
the question came up whether a manual belongs behind the sign-in. It says how the association works
inside: that Google groups decide what a person sees, what an administrator may do, whom to write to.
Nothing kept the manuals out of a search engine.

## Outcome

A manual stays open to anybody, and every answer under `/manual` carries `X-Robots-Tag: noindex`. The
kit's `serveManual()` sets it, so it holds for every app.

## What follows

- A manual holds nothing a stranger must not read: fictional data only, no real person and no
  group's real address. What only the association may know does not go into a manual, nor into this
  repository.
- The header asks a search engine to leave the page out. It is no access rule.
- A reason to revisit it would be a repository that is no longer public.

## Turned down

- **Behind the sign-in.** It would hide nothing, since the text and the screenshots are in this public
  repository. Applicants in Žádosti and guests in Schůzky have no account, and somebody who cannot
  sign in could not read what to do about it. The page would also need the session and the database it
  does without today.
- **Open, as before.** A search for the association could end on the workings of an app inside it.
