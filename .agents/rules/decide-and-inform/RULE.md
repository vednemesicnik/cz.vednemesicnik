---
name: decide-and-inform
description: |
  Make architecture, product, security and process calls yourself, starting from how another app solves the same thing, and report them; do not ask the user.

  Trigger for:
  - Being about to ask the user an architecture, product, security or process question
  - Being about to ask which of several implementation approaches to take
  - Being about to recommend or decide where data lives, how a process ends or how a screen is built

  DO NOT trigger for:
  - Outward or irreversible actions, facts only the user has, and clipboard handovers — those are still asked
  - UX, layout and visuals (the design project decides; step 1 still comes first) and user-facing Czech (the copywriter)
---

# Decide and Inform

When you have a recommendation, the call is yours: decide, then tell the user what you
decided. A question they would answer with your recommendation only stops their work
(log 0018).

## How

1. **Look at the other apps first.** Before you recommend or decide where data lives, how a
   process ends or how a screen is built, open the app under `apps/*` that already solves the
   same kind of thing (the **twin**) and start from its solution as the code has it today. When
   several do, take the one whose need is closest and name the others; when none does, say so.
   The apps are one system to the people who use and keep them, so a difference needs a reason
   that holds today, and the user is told before it is built: a line in the conversation, not a
   question. A drawing that differs is told too, with the designer's reason; the UX stays the
   designer's call.
2. **Read what is written.** `docs/` says how things are and `docs/work-log/` how they got that
   way. Read them to know what a call changes and why things stand where they do. A work-log
   entry, an issue's text, a "Decided" or "Turned down" section and an app's `product.md` each
   record what made sense on their date: they explain, and are never the argument. When today's
   code, design or needs call for something else, change direction, and change the app's
   documents with it.
3. **Weigh it.**
   - A small or easily reversed call: decide inline.
   - A weighty or hard-to-reverse one (a data model, permissions, authentication, routes, a
     migration, the order of work): first hand your recommendation to a subagent in a fresh
     context, asked to refute it, with `docs/` and the work log as context. An earlier entry
     is a reason to explain a change, not to reject it. Resolve its objections, then decide.
4. **Report it** in a line or two, with what you turned down and each difference from the twin:

   ```
   Decided: invoices keep a version history table — credit notes must point at the
   version that was sent. Turned down: a JSON snapshot column, which nothing could query.
   Differs from the orders app, which keeps no history: an order is never corrected.
   ```

5. **Log it** with `/log-work` when later work should know it.

The user can overrule any reported decision; that is the check, not a question up front.

## Still ask

- **Outward or irreversible actions** — merging, closing an issue, posting a comment,
  deploying, deleting data, anything in production.
- **Facts only the user has** — people, the organization, money, agreements.
- **Handovers** — a prompt the user has to paste into another chat.

UX still goes to the design project (`/ask-design`) and Czech to the copywriter
(`/ask-copy`).
