# 0190. The browser remembers what opened a dialog and gives it the focus back

- Date: 2026-12-23
- Issues: #1658

## Context

A dialog of a Remix app is a page at its own address, and closing it is a page change
([0122](0122-esc-presses-a-dialogs-own-way-out-and-the-backdrop-does-nothing.md)). After one the
browser focuses what the server marked with `autofocus`, or `<body>`. After a saved change the server
knows what to mark. After a cancelled dialog nothing changed, and only the browser knows whether it
was opened from a name, from its row's „⋯“ or by its address.

## Outcome

- **An island remembers the opener**, `DialogReturn` in `packages/ui`, which `AppShell` draws, so no
  page of the four apps does anything for it.
- **The focus goes to what opened the dialog**: the link, the button of a `GET` form, or the „⋯“
  whose item it was. When none of them is on the page, it goes to the page's `<h1>`.
- **The window goes back to where it stood**, and no row gets the tint of a change.
- **The memory is in `sessionStorage`**, since some dialogs are opened by loading a whole page.
- **A page's own `autofocus` wins**, so a saved change keeps deciding from the server.

## What follows

- A page a dialog stands over needs an `<h1>` in its `<main>`.
- A dialog opened some other way than by a link or a `GET` form falls back to the heading.
- Without JavaScript nothing changes.

## Turned down

- **The opener in the dialog's address (`?from=`), with the server marking it by `autofocus`.** It
  would work without JavaScript, but every dialog, its form and its way back would have to carry it
  in all four apps, and the row would have to be kept from the tint of a change.
- **Finding the opener by the dialog's address alone.** The name and the „⋯“ of one row lead to the
  same dialog, so the focus could land on the other one.
