import { html, type SafeHtml } from 'remix/html-template'

/**
 * The page a fake app (`pnpm app:fake`) serves its controls on, around `body`, drawn as a
 * blueprint: a grid on blue paper, every `<section>` a numbered panel with its `<h2>` on the
 * frame, a disabled button the choice already made, and a title block naming `app`. Only an
 * app's fake imports it, never its router.
 *
 * The paper is blue in both colour schemes, Prussian with white lines in a light one and midnight
 * with cyan lines in a dark one, so the page keeps `color-scheme: dark` and the browser's own
 * scrollbars stay legible on it.
 */
export function fakeControlsPage(app: string, body: SafeHtml): Response {
  let document = html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${app} · fake app controls</title>
        <style>
          :root {
            color-scheme: dark;
            --paper: #1d4f8f;
            --panel: rgb(29 79 143 / 0.88);
            --ink: #f4f8ff;
            --line: rgb(244 248 255 / 0.85);
            --faint: rgb(244 248 255 / 0.88);
            --rule: rgb(244 248 255 / 0.3);
            --grid-minor: rgb(244 248 255 / 0.07);
            --grid-major: rgb(244 248 255 / 0.17);
            --mark: #ffd25a;
            --mono: ui-monospace, 'SF Mono', 'Cascadia Mono', Menlo, Consolas, monospace;
          }
          @media (prefers-color-scheme: dark) {
            :root {
              --paper: #0a1a33;
              --panel: rgb(10 26 51 / 0.88);
              --ink: #dcf2ff;
              --line: #6fd3ff;
              --faint: rgb(143 220 255 / 0.88);
              --rule: rgb(111 211 255 / 0.3);
              --grid-minor: rgb(111 211 255 / 0.06);
              --grid-major: rgb(111 211 255 / 0.15);
            }
          }
          html {
            background-color: var(--paper);
            background-image:
              linear-gradient(var(--grid-major) 1px, transparent 1px),
              linear-gradient(90deg, var(--grid-major) 1px, transparent 1px),
              linear-gradient(var(--grid-minor) 1px, transparent 1px),
              linear-gradient(90deg, var(--grid-minor) 1px, transparent 1px);
            background-size:
              80px 80px,
              80px 80px,
              16px 16px,
              16px 16px;
            color: var(--ink);
          }
          /* Running text in the system's sans, which reads easier at length; the drawing's
             labels, buttons and code in monospace. */
          body {
            font:
              15px/1.6 system-ui,
              sans-serif;
            margin: 2rem auto;
            max-width: 68rem;
            padding: 0 1rem;
          }
          .sheet {
            border: 4px double var(--line);
            padding: 1.5rem 1.5rem 1rem;
          }
          ::selection {
            background: var(--mark);
            color: var(--paper);
          }
          h1,
          h2,
          h3,
          button,
          code,
          footer {
            font-family: var(--mono);
          }
          h1 {
            font-size: 1.5rem;
            font-weight: 600;
            letter-spacing: 0.12em;
            margin: 0 0 0.5rem;
            text-transform: uppercase;
          }
          /* A dimension line under the drawing's name: the line and its two extension ticks. */
          h1::after {
            background:
              linear-gradient(var(--line), var(--line)) center / 100% 1px no-repeat,
              linear-gradient(var(--line), var(--line)) left / 1px 100% no-repeat,
              linear-gradient(var(--line), var(--line)) right / 1px 100% no-repeat;
            content: '';
            display: block;
            height: 9px;
            margin-top: 0.5rem;
          }
          /* A panel's own paper mutes the grid behind its text. */
          section {
            background: var(--panel);
            border: 1px solid var(--line);
            counter-increment: panel;
            margin-block: 2.25rem;
            padding: 1.25rem 1rem 0.5rem;
            position: relative;
          }
          /* The panel's name sits on its frame, on a patch of plain paper. */
          section > h2 {
            background: var(--paper);
            font-size: 0.875rem;
            font-weight: 600;
            left: 0.75rem;
            letter-spacing: 0.14em;
            margin: 0;
            padding: 0 0.5rem;
            position: absolute;
            text-transform: uppercase;
            top: 0;
            translate: 0 -50%;
          }
          section > h2::before {
            color: var(--mark);
            content: counter(panel, decimal-leading-zero) ' · ';
          }
          /* Registration crosses on two corners of every panel. */
          section::before,
          section::after {
            background:
              linear-gradient(var(--line), var(--line)) center / 100% 1px no-repeat,
              linear-gradient(var(--line), var(--line)) center / 1px 100% no-repeat;
            content: '';
            height: 13px;
            position: absolute;
            width: 13px;
          }
          section::before {
            right: -7px;
            top: -7px;
          }
          section::after {
            bottom: -7px;
            left: -7px;
          }
          h3 {
            border-bottom: 1px dashed var(--rule);
            color: var(--faint);
            font-size: 0.8rem;
            font-weight: 600;
            letter-spacing: 0.12em;
            margin: 1.25rem 0 0.5rem;
            padding-bottom: 0.25rem;
            text-transform: uppercase;
          }
          p {
            margin-block: 0 0.75rem;
            max-width: 75ch;
          }
          ul {
            list-style-type: '+ ';
            margin-block: 0 0.75rem;
            padding-left: 1.5rem;
          }
          li {
            margin-block: 0.4rem;
          }
          li::marker {
            color: var(--mark);
          }
          a {
            color: var(--ink);
            text-decoration-color: var(--faint);
            text-underline-offset: 0.2em;
          }
          a:hover {
            color: var(--mark);
          }
          strong {
            color: var(--mark);
            font-weight: 600;
          }
          code {
            border: 1px dashed var(--rule);
            font-size: 0.875em;
            padding: 0 0.3em;
          }
          form {
            display: inline-block;
            margin: 0 0.5rem 0.5rem 0;
          }
          button {
            background: transparent;
            border: 1px solid var(--line);
            border-radius: 0;
            color: var(--ink);
            cursor: pointer;
            font-size: 0.875rem;
            line-height: 1.4;
            padding: 0.4rem 0.8rem;
            white-space: nowrap;
          }
          button:hover {
            background: var(--line);
            color: var(--paper);
          }
          button:disabled {
            background: var(--ink);
            color: var(--paper);
            cursor: default;
          }
          a:focus-visible,
          button:focus-visible {
            outline: 2px dashed var(--mark);
            outline-offset: 3px;
          }
          table {
            border-collapse: collapse;
            display: block;
            margin-bottom: 0.75rem;
            overflow-x: auto;
          }
          td {
            border-top: 1px solid var(--rule);
            font-size: 0.875rem;
            padding: 0.5rem 0.75rem 0.5rem 0;
            vertical-align: top;
          }
          /* The title block, in the sheet's bottom right corner as on a drawing. */
          footer dl {
            border: 1px solid var(--line);
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            margin: 2rem 0 0 auto;
            max-width: 28rem;
          }
          footer dl > div {
            border: 1px solid var(--rule);
            padding: 0.3rem 0.6rem;
          }
          footer dt {
            color: var(--faint);
            font-size: 0.75rem;
            letter-spacing: 0.12em;
            text-transform: uppercase;
          }
          footer dd {
            font-size: 0.875rem;
            font-weight: 600;
            margin: 0;
          }
        </style>
      </head>
      <body>
        <div class="sheet">
          ${body}
          <footer>
            <dl>
              <div>
                <dt>Project</dt>
                <dd>${app}</dd>
              </div>
              <div>
                <dt>Drawing</dt>
                <dd>Fake app controls</dd>
              </div>
              <div>
                <dt>Database</dt>
                <dd>In memory</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>Dev only</dd>
              </div>
            </dl>
          </footer>
        </div>
      </body>
    </html>`
  return new Response(String(document), { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}

/** A button for each of `choices`, the one that holds locked and marked. */
export function choiceList<Key extends string>(
  action: string,
  name: string,
  choices: readonly { key: Key; label: string }[],
  current: Key,
) {
  return choices.map(
    ({ key, label }) =>
      html`<li>
        <form method="post" action="${action}">
          <input type="hidden" name="${name}" value="${key}" />
          <button type="submit" ${key === current ? html`disabled` : ''}>${label}</button>
          ${key === current ? html`<strong>← now</strong>` : ''}
        </form>
      </li>`,
  )
}

/** The key a form of `choiceList()` sent, or `null` when it is none of `choices`. */
export async function sentChoice<Key extends string>(
  request: Request,
  name: string,
  choices: readonly { key: Key }[],
): Promise<Key | null> {
  let sent = (await request.formData()).get(name)
  return choices.find(({ key }) => key === sent)?.key ?? null
}
