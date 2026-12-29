<p align="center">
  <a href="https://vednemesicnik.cz">
    <img src="packages/ui/favicon/favicon.svg" alt="Vedneměsíčník" width="96" height="96">
  </a>
</p>

<h1 align="center">Vedneměsíčník</h1>

<p align="center">
  The applications of a Czech student magazine and the association behind it.
</p>

<p align="center">
  <a href="https://vednemesicnik.cz">vednemesicnik.cz</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="https://github.com/vednemesicnik/cz.vednemesicnik/releases">Releases</a>
</p>

---

Vedneměsíčník publishes articles, podcasts and printed issues. This repository holds the
magazine's website and the tools its newsroom and association work with. The interfaces are in
Czech, because the people using them are Czech. The code and the documentation are in English.

## Applications

| Application                       | What it is for                                                                                          | Where it runs                                                      |
| --------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [**Web**](apps/web)               | The magazine's public site and its administration: articles, podcasts, the archive of printed issues    | [vednemesicnik.cz](https://vednemesicnik.cz)                       |
| [**Publikace**](apps/publikace)   | Takes an issue from the first draft to print: articles, artworks, authors' consents, proofreading       | [publikace.vednemesicnik.cz](https://publikace.vednemesicnik.cz)   |
| [**Žádosti**](apps/zadosti)       | Requests to the association: an account, a donation's confirmation, a place in the newsroom, membership | [zadosti.vednemesicnik.cz](https://zadosti.vednemesicnik.cz)       |
| [**Schůzky**](apps/schuzky)       | Finds a meeting date by a vote and puts it into the shared calendar                                     | [schuzky.vednemesicnik.cz](https://schuzky.vednemesicnik.cz)       |
| [**Portál**](apps/portal)         | The intranet: what waits for a person in the other apps, and their groups' links                        | [portal.vednemesicnik.cz](https://portal.vednemesicnik.cz)         |
| [**Úkoly**](apps/ukoly)           | A task board for each group, where people take tasks on themselves                                      | [ukoly.vednemesicnik.cz](https://ukoly.vednemesicnik.cz)           |
| [**Fakturace**](apps/fakturace)   | The association's invoices: issuing, sending, payments, repeated invoices                               | Not released yet                                                   |

## How it fits together

All the applications are deployed together, as one image on one [Fly.io](https://fly.io) machine.
A small Node server at the root of the repository, the host, picks the application by the
request's domain. Each application keeps its data in an SQLite database of its own.

```mermaid
flowchart LR
  Visitor([Visitor]) --> Host["Host<br/>server.ts"]
  Host --> Web["Web<br/>React Router"]
  Host --> Publikace
  Host --> Zadosti["Žádosti"]
  Host --> Schuzky["Schůzky"]
  Host --> Portal["Portál"]
  Host --> Ukoly["Úkoly"]

  subgraph Remix["Remix 3 applications"]
    Publikace
    Zadosti
    Schuzky
    Portal
    Ukoly
  end

  Remix --> Shared["packages/ui<br/>packages/server-kit"]
```

|              | Web                                                                              | The other applications                                |
| ------------ | -------------------------------------------------------------------------------- | ----------------------------------------------------- |
| **Built on** | [React Router 8](https://reactrouter.com), React 19, Vite                        | [Remix 3](https://remix.run), run from TypeScript sources |
| **Data**     | SQLite through [Prisma](https://www.prisma.io)                                   | SQLite through `node:sqlite`                          |
| **Tools**    | [Biome](https://biomejs.dev), [Vitest](https://vitest.dev), [Storybook](https://storybook.js.org) | [Oxlint and Oxfmt](https://oxc.rs), `remix test`      |

### Repository layout

```text
apps/          one folder per application
packages/
  ui/          the design system and the components the Remix apps share
  server-kit/  the server code they share: sign-in, database, background jobs
server.ts      the host, with its parts in server/
docker/        the images
scripts/       backups, releases and the repository's tools
docs/          deployment, branching and the work log
```

`apps/dokumenty` is parked code of an application that has not been decided on yet.

## Getting started

You need [Node.js](https://nodejs.org) 26 or newer and [pnpm](https://pnpm.io) 12. Every command
runs from the root of the repository.

```sh
git clone https://github.com/vednemesicnik/cz.vednemesicnik.git
cd cz.vednemesicnik
pnpm install
```

### A Remix application

The quickest way in needs no configuration: `app:fake` starts an application with made-up data
and stand-ins for Google's services.

```sh
pnpm schuzky:app:fake
```

| Application | Command                   | Address                        |
| ----------- | ------------------------- | ------------------------------ |
| Publikace   | `pnpm publikace:app:fake` | <http://127.0.0.1:44110/_fake> |
| Žádosti     | `pnpm zadosti:app:fake`   | <http://127.0.0.1:44210/_fake> |
| Schůzky     | `pnpm schuzky:app:fake`   | <http://127.0.0.1:44310/_fake> |
| Portál      | `pnpm portal:app:fake`    | <http://127.0.0.1:44410/_fake> |
| Úkoly       | `pnpm ukoly:app:fake`     | <http://127.0.0.1:44510/_fake> |

Fakturace, not released yet, has no `app:fake`: `pnpm fakturace:app:dev` starts it on
<http://localhost:44600> with made-up invoices, and signing in needs a Google client in its `.env`.

To run one against real services, fill in its `.env` from the `.env.example` beside it and use
`app:dev` instead.

### The web

Prepare its settings, generated code and database once:

```sh
cp apps/web/.env.example apps/web/.env
pnpm prisma:generate
pnpm gas:types:generate
pnpm prisma:migrate:deploy
pnpm prisma:db:seed
```

Then start it on <http://localhost:3000>:

```sh
pnpm app:dev
```

### Checks

| What                 | The web and the host                 | A Remix application, such as Schůzky         |
| -------------------- | ------------------------------------ | -------------------------------------------- |
| Tests                | `pnpm test`                          | `pnpm schuzky:test`                          |
| Types                | `pnpm app:typecheck`                 | `pnpm schuzky:typecheck`                     |
| Linting, formatting  | `pnpm biome:check`                   | `pnpm schuzky:lint`, `pnpm schuzky:format:check` |

Git hooks, installed by `pnpm install`, run the checks for the files you changed, and CI runs them
on every pull request.

## Contributing

- Branch off `dev` and open the pull request into `dev`. A merge into `main` is a release and
  deploys every application.
- Titles of commits and pull requests follow
  [Conventional Commits](https://www.conventionalcommits.org), such as
  `fix(schuzky): keep the vote after a sign-in`.
- The repository is public, so tests, examples and documentation use made-up people and addresses
  only, on the domains `vednemesicnik.test` and `external.test`.
- [Issues](https://github.com/vednemesicnik/cz.vednemesicnik/issues) of every application are kept
  here, told apart by labels.

The whole flow is in the [branching model](docs/_branching-model.md). Coding agents start from
[AGENTS.md](AGENTS.md), which is also the most detailed guide to the repository's conventions.

## Documentation

- [Repository](docs/README.md): deployment, backups, branching and releases
- [Work log](docs/work-log/README.md): what was decided, when and why
- [Web](apps/web/docs/README.md): roles, the life of an article, typography
- [Publikace](apps/publikace/README.md), [Žádosti](apps/zadosti/README.md),
  [Schůzky](apps/schuzky/README.md), [Portál](apps/portal/README.md) and
  [Úkoly](apps/ukoly/README.md): each with its product, architecture and security documents
- [Fakturace](apps/fakturace/README.md): its product and architecture documents
- [Shared components](packages/ui/docs/components.md) and
  [shared server modules](packages/server-kit/docs/modules.md)

## Licence

The Remix applications and the shared packages are released under the MIT licence, each with its
own `LICENSE` file. The web has no licence file yet.
