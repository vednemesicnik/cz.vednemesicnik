---
name: one-topic-per-file
description: |
  One topic per file, and one action per file, in the Remix apps and their packages.

  Trigger for:
  - Adding an action to a controller
  - Adding a function to a module that already has one
  - Adding tests to a file that already has many
  - A file that fails the lint rule `max-lines`

  DO NOT trigger for:
  - Components in a package or in `app/ui/`, whose layout is Component Files
paths:
  - 'apps/{publikace,zadosti,schuzky,portal,ukoly,fakturace}/**/*.{ts,tsx}'
  - 'packages/{ui,server-kit}/**/*.{ts,tsx}'
---

# One Topic per File

The names below are invented; they illustrate the shape, not files of the app.

## An action lives in a file of its own

The controller registers the actions and hands them what they need. It holds no handler longer
than a few lines, no text and no helper.

```
// bad
app/actions/invoices/controller.tsx       → show, send, cancel, their texts, limits and helpers

// good
app/actions/invoices/controller.tsx       → createController(routes.invoices, { actions: … })
app/actions/invoices/send-invoice.tsx
app/actions/invoices/send-invoice.test.ts
app/actions/invoices/cancel-invoice.tsx
app/actions/invoices/cancel-invoice.test.ts
```

`createAction` from `remix/router` keeps an action typed outside its controller. A dialog's `GET`
and the `POST` it sends are one topic and share a file.

```ts
export function cancelInvoice({ invoices, now }: InvoicesDependencies) {
  return createAction(routes.invoices.cancel, {
    middleware: [requireClerk()],
    async handler(context) {
      // …
    },
  })
}
```

What several actions need, such as the one that finds the invoice and checks who asks, is a file
too, and takes its dependencies as arguments.

## A module has one topic

A function with logic of its own gets its own file, named after it, with its test beside it.
Small functions may share a file when they are one topic: they change together and one test covers
them, such as the sentences that count invoices.

Name the file after that topic. If the name needs an _and_, or would be `utils` or `helpers`, the
file holds two topics.

```
// bad
app/domain/invoice.ts                     → reading the form, totals, reminders, texts

// good
app/domain/invoice-form.ts
app/domain/invoice-totals.ts
app/domain/reminder-day.ts
```

## A module the browser loads is split only by topic

The asset server sends every module as a file of its own, so each split under a `public/` folder
is one more request before the page comes alive.

## The length is checked

`max-lines` in each `.oxlintrc.json` allows 400 lines of code in a file and 600 in a test, blank
lines and comments left out. It is an alarm, not a target: a file of 200 lines with two topics is
split as well.

The files that were longer when the rule came are listed in the app's `.oxlintrc.json`. **The list
only shrinks.** New code goes beside a listed file, into one of its own, and a file that fits is
taken off the list in the PR that made it fit. Don't split a listed file as a drive-by: moving code
is a PR of its own.

## Why

A controller collects every action of its page, so it grows with every feature, and nobody's
change is the one that made it too long. In a file of thousands of lines a reader cannot tell what
an action depends on, two branches meet in the same place, and a reviewer sees a diff without its
surroundings.

The web goes further, with one exported function per file. Here small functions of one topic stay
together, because their sentences and rules are read and changed side by side.
