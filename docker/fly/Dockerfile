# syntax=docker/dockerfile:1
# Pin the Dockerfile frontend so every builder (incl. Fly's Depot) uses the same
# feature set — notably the `env=` secret-mount target below — instead of the
# builder's default, which may be older and reject newer keys.

# Base node image
FROM node:26-slim AS base

# Set node environment
ENV NODE_ENV=production

# Install system dependencies: openssl + sqlite3 for the database, and
# ca-certificates so CLI tools with their own TLS stack (notably sentry-cli, which
# uploads source maps during the build) can verify HTTPS certificates. node:26-slim
# ships without CA certs; Node's bundled store covers the app but not sentry-cli.
RUN apt-get update && apt-get install -y ca-certificates openssl sqlite3

# Install pnpm globally, pinned for reproducible builds. Baked into the shared
# base stage, since the entrypoint runs pnpm at startup. Keep the version in sync
# with the "packageManager" field in package.json (the project's declared pnpm version).
RUN npm install -g pnpm@12.18.0

# Install all node_modules, including dev dependencies
FROM base AS deps

# The image mirrors the repository under /srv: the host at the root, each application
# under apps/, the packages they share under packages/. Only the manifests here, so the
# install layer stays cached until a dependency changes.
WORKDIR /srv

ADD package.json pnpm-lock.yaml pnpm-workspace.yaml ./
ADD apps/web/package.json apps/web/package.json
ADD apps/portal/package.json apps/portal/package.json
ADD apps/publikace/package.json apps/publikace/package.json
ADD apps/zadosti/package.json apps/zadosti/package.json
ADD apps/schuzky/package.json apps/schuzky/package.json
ADD apps/ukoly/package.json apps/ukoly/package.json
ADD apps/fakturace/package.json apps/fakturace/package.json
ADD packages/server-kit/package.json packages/server-kit/package.json
ADD packages/ui/package.json packages/ui/package.json
RUN pnpm install --frozen-lockfile

# Setup production node_modules
FROM base AS production-deps

WORKDIR /srv

ADD package.json pnpm-lock.yaml pnpm-workspace.yaml ./
ADD apps/web/package.json apps/web/package.json
ADD apps/portal/package.json apps/portal/package.json
ADD apps/publikace/package.json apps/publikace/package.json
ADD apps/zadosti/package.json apps/zadosti/package.json
ADD apps/schuzky/package.json apps/schuzky/package.json
ADD apps/ukoly/package.json apps/ukoly/package.json
ADD apps/fakturace/package.json apps/fakturace/package.json
ADD packages/server-kit/package.json packages/server-kit/package.json
ADD packages/ui/package.json packages/ui/package.json
RUN pnpm install --prod --frozen-lockfile

# Build the web
FROM base AS build

# Set DATABASE_URL for Prisma generation
ENV DATABASE_URL="file:/data/sqlite.db"

# Sentry org/project are non-secret build-time inputs for source-map upload. Only
# the auth token is a secret (mounted below); these two just identify the target.
ARG SENTRY_ORG
ARG SENTRY_PROJECT
ENV SENTRY_ORG=$SENTRY_ORG
ENV SENTRY_PROJECT=$SENTRY_PROJECT

WORKDIR /srv

COPY --from=deps /srv/node_modules /srv/node_modules
COPY --from=deps /srv/apps/web/node_modules /srv/apps/web/node_modules

# Only the web, so a change elsewhere in the repository doesn't rebuild it. The root
# manifest and the workspace file let the root scripts below forward to it.
ADD package.json pnpm-workspace.yaml ./
ADD apps/web apps/web

# Run the Prisma type generator
RUN pnpm prisma:generate

# Generate the GAS response types from the committed schemas (offline)
RUN pnpm gas:types:generate

# Run the build. SENTRY_AUTH_TOKEN is mounted as a BuildKit build secret and exposed
# to this step only (never baked into a layer). The `env=` target needs the pinned
# frontend (see the `# syntax` directive at the top). The secret is optional: absent
# → the var is empty and the vite/RR config skips Sentry entirely, so a token-less
# build still succeeds.
RUN --mount=type=secret,id=sentry_auth_token,env=SENTRY_AUTH_TOKEN \
    pnpm app:build

# Finally, build the production image with minimal footprint
FROM base

ENV BASE_URL="https://vednemesicnik.cz"
ENV DATABASE_URL="file:/data/sqlite.db"
# Pre-generated image variants and issue PDFs live on the mounted volume, next to
# the SQLite DB.
ENV IMAGE_STORE_PATH="/data/images"
ENV PDF_STORE_PATH="/data/pdfs"
ENV HOST="0.0.0.0"
ENV PORT="8080"
# The web's authors follow the newsroom's roster in Publikace, asked at its public address as
# Portál asks it (log 0170). Off until ROSTER_SOURCE_SECRET is set.
ENV ROSTER_SOURCE_URL="https://publikace.vednemesicnik.cz"
# Each app's configuration that is not secret, under the prefix the host strips
# (server/app-environment.ts); their secrets are fly secrets, listed in
# docs/_deploy-to-fly.md. Each database is a file of its own on the same volume.
ENV PUBLIKACE_APP_ORIGIN="https://publikace.vednemesicnik.cz"
ENV PUBLIKACE_AUTHORIZED_DOMAIN="vednemesicnik.cz"
ENV PUBLIKACE_DATABASE_PATH="/data/publikace.sqlite"
ENV PUBLIKACE_DRIVE_ACCOUNT_EMAIL="publikace.app@vednemesicnik.cz"
ENV ZADOSTI_APP_ORIGIN="https://zadosti.vednemesicnik.cz"
ENV ZADOSTI_AUTHORIZED_DOMAIN="vednemesicnik.cz"
ENV ZADOSTI_DATABASE_PATH="/data/zadosti.sqlite"
ENV ZADOSTI_APP_ACCOUNT_EMAIL="zadosti.app@vednemesicnik.cz"
ENV SCHUZKY_APP_ORIGIN="https://schuzky.vednemesicnik.cz"
ENV SCHUZKY_AUTHORIZED_DOMAIN="vednemesicnik.cz"
ENV SCHUZKY_DATABASE_PATH="/data/schuzky.sqlite"
ENV SCHUZKY_APP_ACCOUNT_EMAIL="schuzky.app@vednemesicnik.cz"
ENV SCHUZKY_ZADOSTI_ORIGIN="https://zadosti.vednemesicnik.cz"
ENV PORTAL_APP_ORIGIN="https://portal.vednemesicnik.cz"
ENV PORTAL_AUTHORIZED_DOMAIN="vednemesicnik.cz"
ENV PORTAL_DATABASE_PATH="/data/portal.sqlite"
# The public addresses of the sources Portál asks over the network, as Schůzky asks Žádosti: their
# records are DNS only, so the call never meets Cloudflare (log 0170). Each source stays off until
# its secret is set.
ENV PORTAL_SOURCE_URL_PUBLIKACE="https://publikace.vednemesicnik.cz"
ENV PORTAL_SOURCE_URL_ZADOSTI="https://zadosti.vednemesicnik.cz"
ENV PORTAL_SOURCE_URL_SCHUZKY="https://schuzky.vednemesicnik.cz"
ENV PORTAL_SOURCE_URL_UKOLY="https://ukoly.vednemesicnik.cz"
ENV UKOLY_APP_ORIGIN="https://ukoly.vednemesicnik.cz"
ENV UKOLY_AUTHORIZED_DOMAIN="vednemesicnik.cz"
ENV UKOLY_DATABASE_PATH="/data/ukoly.sqlite"
ENV FAKTURACE_APP_ORIGIN="https://fakturace.vednemesicnik.cz"
ENV FAKTURACE_APP_ACCOUNT_EMAIL="fakturace.app@vednemesicnik.cz"
ENV FAKTURACE_AUTHORIZED_DOMAIN="vednemesicnik.cz"
ENV FAKTURACE_DATABASE_PATH="/data/fakturace.sqlite"
# pnpm runs as the version installed above. Without this, and with no lockfile in the image,
# it looks up the "packageManager" version in the npm registry at the start, even when it is
# that version, and the machine doesn't start while the registry is out of reach. Only in
# this stage: a build has a network, and there pnpm should switch to the declared version.
ENV pnpm_config_pm_on_fail="ignore"
# For WAL support: https://github.com/prisma/prisma-engines/issues/4675#issuecomment-1914383246
ENV PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK="1"
# Fewer glibc malloc arenas, so Sharp's freed memory is reused instead of piling
# up on the 1 GB VM (see app/utils/sharp.server.ts).
ENV MALLOC_ARENA_MAX="2"

# Add shortcut for connecting to database CLI
ADD scripts/database-cli.sh /usr/local/bin/database-cli
RUN chmod +x /usr/local/bin/database-cli

# Add shortcut for the object-store CLI (S3/Tigris bucket over `fly ssh`). The
# CLI is a Node 26 TypeScript file run via native type stripping, reusing the
# already-bundled @aws-sdk/client-s3 — no extra dependency, no tsx.
ADD apps/web/scripts/object-store.sh /usr/local/bin/object-store
RUN chmod +x /usr/local/bin/object-store

WORKDIR /srv

COPY --from=production-deps /srv/node_modules /srv/node_modules
COPY --from=production-deps /srv/apps/web/node_modules /srv/apps/web/node_modules
COPY --from=production-deps /srv/apps/publikace/node_modules /srv/apps/publikace/node_modules
COPY --from=production-deps /srv/apps/zadosti/node_modules /srv/apps/zadosti/node_modules
COPY --from=production-deps /srv/apps/schuzky/node_modules /srv/apps/schuzky/node_modules
COPY --from=production-deps /srv/apps/portal/node_modules /srv/apps/portal/node_modules
COPY --from=production-deps /srv/apps/ukoly/node_modules /srv/apps/ukoly/node_modules
COPY --from=production-deps /srv/apps/fakturace/node_modules /srv/apps/fakturace/node_modules
COPY --from=production-deps /srv/packages/server-kit/node_modules /srv/packages/server-kit/node_modules
COPY --from=production-deps /srv/packages/ui/node_modules /srv/packages/ui/node_modules
# pnpm-workspace.yaml carries verifyDepsBeforeRun: false, which stops pnpm
# from reinstalling the full (dev) dependency tree over the network when the
# entrypoint runs `pnpm prisma:migrate:deploy` at startup. It also lists apps/*,
# so the root script can forward to the web.
COPY pnpm-workspace.yaml package.json ./
# The host that serves the build (app:start), run by Node's type stripping.
COPY server.ts ./
COPY server server
# Sentry instrument — app:start-with-sentry --imports it, so it must be in the image.
COPY instrument.server.ts ./
COPY scripts/docker-entry-point-fly.sh scripts/docker-entry-point.sh

# The web: its build, the generated clients, and what migrations and the CLIs read.
COPY --from=build /srv/apps/web/build apps/web/build
COPY --from=build /srv/apps/web/generated apps/web/generated
COPY apps/web/package.json apps/web/prisma.config.ts apps/web/
COPY apps/web/constants/env.ts apps/web/constants/env.ts
COPY apps/web/prisma/schema.prisma apps/web/prisma/schema.prisma
COPY apps/web/prisma/migrations apps/web/prisma/migrations
COPY apps/web/app/utils/sentry/scrub-sentry-event.ts apps/web/app/utils/sentry/scrub-sentry-event.ts
COPY apps/web/scripts/object-store-cli.ts apps/web/scripts/object-store-cli.ts
# The statutes the membership application links to.
COPY apps/web/documents apps/web/documents

# Publikace runs from its sources, which its own loader transforms at start; the loader
# reads tsconfig.json for the JSX runtime and package.json for the module type. Its
# migrations run at its start too, and remix.json points the `remix db` CLI at them.
# .browserslistrc is the browser floor its asset server compiles for.
COPY apps/publikace/package.json apps/publikace/tsconfig.json apps/publikace/remix.json apps/publikace/.browserslistrc apps/publikace/
COPY apps/publikace/app apps/publikace/app
COPY apps/publikace/db/migrations apps/publikace/db/migrations
# The manual at /manual, a static page with its screenshots.
COPY apps/publikace/static apps/publikace/static
# Žádosti runs from its sources, which its own loader transforms at start; the loader reads
# tsconfig.json for the JSX runtime and package.json for the module type. Its migrations run
# at its start too, and remix.json points the `remix db` CLI at them. .browserslistrc is the
# browser floor its asset server compiles for.
COPY apps/zadosti/package.json apps/zadosti/tsconfig.json apps/zadosti/remix.json apps/zadosti/.browserslistrc apps/zadosti/
COPY apps/zadosti/app apps/zadosti/app
COPY apps/zadosti/db/migrations apps/zadosti/db/migrations
# The manual at /manual, a static page with its screenshots.
COPY apps/zadosti/static apps/zadosti/static
# Schůzky runs from its sources, which its own loader transforms at start; the loader reads
# tsconfig.json for the JSX runtime and package.json for the module type. Its migrations run
# at its start too, and remix.json points the `remix db` CLI at them. .browserslistrc is the
# browser floor its asset server compiles for.
COPY apps/schuzky/package.json apps/schuzky/tsconfig.json apps/schuzky/remix.json apps/schuzky/.browserslistrc apps/schuzky/
COPY apps/schuzky/app apps/schuzky/app
COPY apps/schuzky/db/migrations apps/schuzky/db/migrations
# The manual at /manual, a static page with its screenshots.
COPY apps/schuzky/static apps/schuzky/static
# Portál runs from its sources, which its own loader transforms at start; the loader reads
# tsconfig.json for the JSX runtime and package.json for the module type. Its migrations run
# at its start too, and remix.json points the `remix db` CLI at them. .browserslistrc is the
# browser floor its asset server compiles for.
COPY apps/portal/package.json apps/portal/tsconfig.json apps/portal/remix.json apps/portal/.browserslistrc apps/portal/
COPY apps/portal/app apps/portal/app
COPY apps/portal/db/migrations apps/portal/db/migrations
# The manual at /manual, a static page with its screenshots.
COPY apps/portal/static apps/portal/static
# Úkoly runs from its sources, which its own loader transforms at start; the loader reads
# tsconfig.json for the JSX runtime and package.json for the module type. Its migrations run
# at its start too, and remix.json points the `remix db` CLI at them. .browserslistrc is the
# browser floor its asset server compiles for.
COPY apps/ukoly/package.json apps/ukoly/tsconfig.json apps/ukoly/remix.json apps/ukoly/.browserslistrc apps/ukoly/
COPY apps/ukoly/app apps/ukoly/app
COPY apps/ukoly/db/migrations apps/ukoly/db/migrations
# The manual at /manual, a static page with its screenshots.
COPY apps/ukoly/static apps/ukoly/static
# Fakturace runs from its sources, which its own loader transforms at start; the loader reads
# tsconfig.json for the JSX runtime and package.json for the module type. Its migrations run
# at its start too, and remix.json points the `remix db` CLI at them. .browserslistrc is the
# browser floor its asset server compiles for.
COPY apps/fakturace/package.json apps/fakturace/tsconfig.json apps/fakturace/remix.json apps/fakturace/.browserslistrc apps/fakturace/
COPY apps/fakturace/app apps/fakturace/app
COPY apps/fakturace/db/migrations apps/fakturace/db/migrations
# The favicon and the logos, served as they are.
COPY apps/fakturace/public apps/fakturace/public
# The import of the old invoices, run by hand on the machine at the go-live (#1956).
COPY apps/fakturace/scripts/import-invoices.ts apps/fakturace/scripts/import-invoices.ts
COPY apps/fakturace/scripts/import-invoices apps/fakturace/scripts/import-invoices
# The design system's copy, the generic components the apps draw with and their favicons, run
# from their sources like the apps' own, with the tsconfig.json that gives them the JSX runtime.
COPY packages/ui packages/ui
# The server code the apps run on (the asset server, database, environment rule), run from
# its sources the same way.
COPY packages/server-kit packages/server-kit

# Publikace's, Žádosti's, Schůzky's, Portál's, Úkoly's and Fakturace's tags and commits, from
# deploy.yml, last so that every layer above stays cached when only the commit changes. Empty
# outside a deploy; each app then shows the commit alone, or nothing, and Sentry's reports carry
# what there is.
ARG PUBLIKACE_VERSION=""
ARG PUBLIKACE_COMMIT=""
ARG ZADOSTI_VERSION=""
ARG ZADOSTI_COMMIT=""
ARG SCHUZKY_VERSION=""
ARG SCHUZKY_COMMIT=""
ARG PORTAL_VERSION=""
ARG PORTAL_COMMIT=""
ARG UKOLY_VERSION=""
ARG UKOLY_COMMIT=""
ARG FAKTURACE_VERSION=""
ARG FAKTURACE_COMMIT=""
ENV PUBLIKACE_VERSION=$PUBLIKACE_VERSION
ENV PUBLIKACE_COMMIT=$PUBLIKACE_COMMIT
ENV ZADOSTI_VERSION=$ZADOSTI_VERSION
ENV ZADOSTI_COMMIT=$ZADOSTI_COMMIT
ENV SCHUZKY_VERSION=$SCHUZKY_VERSION
ENV SCHUZKY_COMMIT=$SCHUZKY_COMMIT
ENV PORTAL_VERSION=$PORTAL_VERSION
ENV PORTAL_COMMIT=$PORTAL_COMMIT
ENV UKOLY_VERSION=$UKOLY_VERSION
ENV UKOLY_COMMIT=$UKOLY_COMMIT
ENV FAKTURACE_VERSION=$FAKTURACE_VERSION
ENV FAKTURACE_COMMIT=$FAKTURACE_COMMIT

ENTRYPOINT [ "/srv/scripts/docker-entry-point.sh" ]
