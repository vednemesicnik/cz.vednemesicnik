# 0161. The Remix apps share the Google sign-in's flow, and keep what follows it

- Date: 2026-12-17
- Issues: #1517

## Context

The kit's `sign-in/` held the pieces of a Google sign-in (log 0103, 0104), but Účty and Schůzky
each wrote the same glue on them: the controller of `start` and `callback` with the fake Google's
way, the domain decision, the session module, the sign-out and the refusal of a request without a
sign-in. Publikace's controller and sign-out were the same skeleton, and Portál (#1500) was
writing a fourth copy. Diffing them showed one flow with four points where the apps differ: who
may sign in, where a refusal goes, what is recorded of a sign-in, and what the new session holds.

## Outcome

**The flow is the kit's; the four points are hooks the app fills.**
`createGoogleSignInController()` runs the code flow, the fake Google, the log line of a return that
did not finish, the session's rotation, the redirect and the signed-in-until marker, and asks the
app to `decide`, `refuse`, `record` and `open`. `record` runs before `completeAuth()` and `open`
after it, the order every app kept, so an error while recording leaves the session as it was.

**Every name stays the app's.** The cookie prefix and path, the session keys, the routes, the
`?error=` codes beyond the domain's and every sentence are passed in; nothing in the kit names an
app. `signInSessions()`, `signOut()` and `createSignInRedirect()` take them as arguments the same
way.

**The domain decision is shared, a list on top of it is not.** `decideDomainSignIn()` is Schůzky's
and Portál's whole policy; Účty layers its administrators' list over it and keeps `not-admin`.

**The hooks see the app's own request context**, read off `RouterTypes` as the router's default
is, so a hook reads `Access` or `Session` without a cast.

## What follows

- Portál adopts the kit's modules in #1500 instead of its copies.
- Publikace runs on the controller and the sign-out only. Its sessions keep its access decision
  and its re-checks in the session, and its refusal tells a lost access (`AccessLoss`) apart from
  an expiry, so its session module and `signInRedirect` stay its own. A second app that needs
  either is the moment to move them.
- Publikace's `decideAccess` keeps its own domain check inside its access policy.

## Turned down

- **One hook after the rotation**, recording and filling the session together: shorter, but an
  error while recording would leave a rotated, empty session behind.
- **A generic request context on the controller** that each app names: the apps already declare
  theirs in `RouterTypes`, which the router itself reads.
