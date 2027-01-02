# Deploy to Fly.io

## How to deploy to Fly.io

1. Create a new app on Fly.io specified by the `fly.toml` file. Do not deploy the app yet.
```shell
fly launch --no-deploy
```
2. Create a new volume for the persistent data storage. (region: Frankfurt, size: 1GB)
```shell
fly volume create data --count 1 --region fra --size 1 --app cz-vednemesicnik
```
3. Set secrets for the app.
```shell
fly secrets set SESSION_SECRET="$(pnpm -s secret:generate)" HONEYPOT_SECRET="$(pnpm -s secret:generate)" --app cz-vednemesicnik
```
4. Deploy the app.
```shell
fly deploy
```

## Continuous deployment (CI/CD)

Deploys are automated: merging a PR to `main` triggers
`.github/workflows/deploy.yml`, which first runs every check workflow (via
`workflow_call` on `web.yml` and `repo.yml`) and then deploys with `flyctl deploy` only
if all checks pass. Per the [branching model](./_branching-model.md), `main` is only
updated by release PRs (`dev → main`) and hotfix PRs — so every deploy
corresponds to a release, and day-to-day merges into `dev` never deploy.

Deploys run under a GitHub **`production` environment** (visible in the repo's
Deployments), queue rather than run in parallel (`concurrency: deploy-production`,
`cancel-in-progress: false`), and wait for the `/health` check in `fly.toml`
before reporting success. Migrations run via the container entrypoint
(`scripts/docker-entry-point-fly.sh` → `pnpm prisma:migrate:deploy`), not the
workflow.

### One-time setup

1. Create an **app-scoped** deploy token — never a personal `fly auth token`,
   which has full account access:
   ```shell
   fly tokens create deploy -a cz-vednemesicnik
   ```
2. In GitHub: Settings → Environments → **New environment** `production`.
3. Add the token as an environment secret named `FLY_API_TOKEN` **on the
   `production` environment** (not a repo-wide secret), so only the deploy job
   can read it:
   ```shell
   gh secret set FLY_API_TOKEN --env production
   ```

### Sentry source-map upload (build-time)

Production stack traces are symbolicated against the original TypeScript because the
deploy build uploads source maps to Sentry. This is a **build-time** step, distinct
from the runtime `SENTRY_DSN` (a Fly secret that gates the SDK at runtime).

The build runs inside the Fly remote Docker builder (`flyctl deploy --remote-only`),
so the auth token reaches it as a **BuildKit build secret** — never baked into an
image layer, never a Fly runtime secret. `docker/fly/Dockerfile` mounts it for the
`pnpm app:build` step only (`required=false`); `docker/local/Dockerfile` is untouched,
so local images never upload. When the token is absent the Sentry Vite plugin is not
wired at all, so `pnpm app:build` is unchanged (no maps generated, no upload).

The plugin uploads the maps keyed by injected debug IDs and then deletes every `.map`
from the deployed assets, so source maps are never served publicly.

One-time setup:

1. Create a Sentry **Organization Auth Token** with the `org:ci` scope (covers source
   map upload and release creation) — Sentry → Settings → Auth Tokens; region `de`.
2. Add it as a GitHub Actions secret and the org/project slugs as variables, all on the
   `production` environment (like `FLY_API_TOKEN`, so only the deploy job reads them).
   The deploy workflow passes them via `--build-secret` / `--build-arg`:
   ```shell
   gh secret set SENTRY_AUTH_TOKEN --env production
   gh variable set SENTRY_ORG --env production --body "<org-slug>"
   gh variable set SENTRY_PROJECT --env production --body "<project-slug>"
   ```

If the secret/variables are unset, deploys still succeed — they just ship without
source maps (unsymbolicated traces), never failing the build.

### Manual deploy (fallback)

The manual path still works if you ever need it (token expired, CI down):

```shell
fly deploy --app cz-vednemesicnik
```

It ships without Publikace's, Žádosti's, Schůzky's, Portál's, Úkoly's and Fakturace's versions: their panels then
show no version line, and their Sentry reports carry none. To keep them, pass the tags and the short
commit the CI deploy would
(`--build-arg PUBLIKACE_VERSION=publikace-vX.Y.Z --build-arg PUBLIKACE_COMMIT=<7 characters>`,
and `ZADOSTI_VERSION=zadosti-vX.Y.Z`, `ZADOSTI_COMMIT`, `SCHUZKY_VERSION=schuzky-vX.Y.Z`,
`SCHUZKY_COMMIT`, `PORTAL_VERSION=portal-vX.Y.Z`, `PORTAL_COMMIT`, `UKOLY_VERSION=ukoly-vX.Y.Z`,
`UKOLY_COMMIT`, `FAKTURACE_VERSION=fakturace-vX.Y.Z`, once it has a first version, and `FAKTURACE_COMMIT` the same way).

## Rolling back

Production goes back by deploying the image of an earlier release. The databases stay as the
newer release left them, and what that means differs:

- **The web's** previous image starts as it is, over migrations that applied: `prisma migrate deploy`
  passes over one the image does not have. A web migration that **failed** stops every image, and
  all seven apps with it (§ When the machine does not start).
- **A Remix app's** previous image (Publikace, Žádosti, Schůzky, Portál, Úkoly, Fakturace) refuses a database that
  holds a migration it does not know, and answers 503 on its hosts while the others run
  ([why](work-log/0201-a-remix-app-refuses-a-newer-database-and-a-rollback-reverts-the-migrations-first.md)).
  The release's migrations are reverted first, which deletes what was written into what they added.

**Fix forward when you can.** When the apps start and one part is wrong, a
[hotfix](_branching-model.md#hotfix-procedure) loses nothing. Roll back when production does not
serve, or does harm until it is fixed.

The release PR's **Rollback** section says which migrations the release brought, the command for
each app and what it deletes. Going back over more than one release takes the migrations of all of
them, and the web's have to be read too: an older image fails on a column a later one dropped.

1. **Find the image** to go back to: the newest one from before the merge of the release being
   undone, or of the oldest one of several. Go by the time, since a deploy that ran twice left two
   images of the same code. Fly does not promise to keep old images for ever.
   ```shell
   fly releases --app cz-vednemesicnik --image
   ```
2. **Let no deploy run**, and merge nothing into `main` until step 8: `main` still carries the
   release, so the next push to it ships it again.
3. **Without a migration of a Remix app**, go to step 6.
4. **Take a snapshot of the volume.** It is the only copy of what is about to be deleted that holds
   Žádosti's donation requests, enrolments and applications for membership with their signed
   declarations (`/data/zadosti-scans`), which `pnpm db:backup` leaves out
   ([why](_manual-database-backup.md#automated-backups)). Wait until the list shows it; it is
   kept for 5 days.
   ```shell
   fly volumes list --app cz-vednemesicnik
   fly volumes snapshots create <volume-id>
   fly volumes snapshots list <volume-id>
   ```
   It is taken while the apps run, and one tried on 24 December 2026 was in the list within a
   minute. Fly names no limit on their number, and the first 10 GB stored in a month are free. If it
   refuses one all the same, copy the database of each app to be reverted beside it, in the console of
   step 5, and delete the copy once production is right:
   `sqlite3 "$ZADOSTI_DATABASE_PATH" ".backup /data/zadosti-before-rollback.db"`.
5. **Revert the migrations, while the newer image still runs**, for each app the release brought
   one to. `--to` names the first of them, and everything after it goes too. Look at the list first:
   ```shell
   fly ssh console --app cz-vednemesicnik
   cd /srv/apps/publikace
   export DATABASE_PATH="$PUBLIKACE_DATABASE_PATH"
   node_modules/.bin/remix db rollback --to <id>_<name> --dry-run
   ```
   When it lists the release's migrations and nothing else, run it without `--dry-run`. For the
   others the folder and the variable change: `zadosti` and `$ZADOSTI_DATABASE_PATH`, `schuzky` and
   `$SCHUZKY_DATABASE_PATH`, `portal` and `$PORTAL_DATABASE_PATH`, `ukoly` and
   `$UKOLY_DATABASE_PATH`, `fakturace` and `$FAKTURACE_DATABASE_PATH`.

   Reverting `20261226120000_membership_applications` deletes the applications for membership, but not
   their signed declarations in `/data/zadosti-scans`, which the older image does not sweep. Delete the
   folder after step 7 and before step 8, never later: once a newer image runs, it holds new
   applicants' declarations, and its hourly sweep clears the old ones by itself.

   A migration that failed left nothing behind and is not in the list, nor are those after it. An
   app whose first one failed says `no migrations to revert` and needs nothing.

   Never `--step`: on the older image it would revert that image's own newest migrations, with
   their data, while `--to` is refused there as an _Unknown migration target_.
6. **Deploy the previous image at once**, from a checkout of `main`. Until it runs, the app's pages
   and jobs meet a schema they do not know, and a restart of the machine would apply the
   migrations again.

   Only for an image from before `ukoly-v1.0.0`, and only when `PORTAL_SOURCE_SECRET_UKOLY` is set:
   Úkoly answers 404 there, so Portál would show its cards as unavailable and log a failure every
   minute; an image from before #1854 does not even carry the source's address, and Portál refuses to
   start with a secret alone. Unset it first, staged, so that the deploy below applies it and nothing
   restarts before:
   ```shell
   fly secrets unset --stage PORTAL_SOURCE_SECRET_UKOLY --app cz-vednemesicnik
   ```
   Then the image:
   ```shell
   fly deploy --app cz-vednemesicnik --image registry.fly.io/cz-vednemesicnik:deployment-<id>
   ```
   `fly.toml` comes from the checkout, and the secrets stay as they are now, with any
   staged change applied. The web's older image may require one that has been unset since: its log
   then says `Invalid environment variables` with the name. When the name belongs to a part of the web
   that was retired, any value that is not empty starts it.
7. **Check** `https://vednemesicnik.cz/health` and `/sign-in` of Publikace, Žádosti, Schůzky,
   Portál and Úkoly, where a refused start answers 503; `fly logs` names the reason. On an image from
   before `ukoly-v1.0.0` Úkoly answers 404. Fakturace answers 404 behind its release gate, and 503
   when its start was refused.
8. **Put `main` right** with a hotfix that repairs the release or reverts it. Run `pnpm db:backup`
   right before its merge: its deploy applies the reverted migrations it still carries, and takes a
   backup itself only when the hotfix changes a migration's file. The tables they add start empty.
   Copy the release's **Rollback** section into its PR. When step 6 unset `PORTAL_SOURCE_SECRET_UKOLY`,
   Úkoly's cards come back to Portál only with a new pair of secrets (§ Portál below), since Fly does
   not show the value of the old one.

### When the list holds more than the release's

Migrations go back in the order of their ids. When one of the release's sorts before a migration
that production already had, `--to` takes that one too. Put the release's own into a folder and
name it; the command then leaves the others alone:

```shell
mkdir /tmp/release
cp -r db/migrations/<id>_<name> /tmp/release/
node_modules/.bin/remix db rollback --migrations /tmp/release --to <id>_<name> --dry-run
```

It is safe only when no migration that stays builds on one that goes.

### When the machine does not start

Step 5 needs a machine that runs. `fly logs --app cz-vednemesicnik` says which of the two it is.

**The web's migration failed** (`P3018`, then `P3009` at every start). The entrypoint stops there, for
the previous image too, and no Remix app has migrated yet. The failed migration has to be marked as
rolled back, on a machine whose entrypoint is replaced so that it stays up. This way in has not
been tried on Fly yet:

```shell
fly machine list --app cz-vednemesicnik
fly machine update <machine-id> --app cz-vednemesicnik --entrypoint "sleep infinity" --skip-health-checks
fly ssh console --app cz-vednemesicnik
```

An image from before #1917 asks the npm registry for its own version of pnpm, so neither its start
nor `pnpm` in its console works while the registry is out of reach. In the console, put
`pnpm_config_pm_on_fail=ignore` before the command; for the start, add
`--env pnpm_config_pm_on_fail=ignore` to the deploy of step 6, which has not been tried on Fly yet.

On the machine, look with `database-cli` at what the script left, since the statements before the
one that failed may stay, and undo it by hand or restore the web's `-pre-migration` backup, which
also takes the failed migration out of the journal. Otherwise mark it:

```shell
cd /srv
pnpm --filter web exec prisma migrate resolve --rolled-back <migration>
```

Then go to step 6, and check in `fly machine status <machine-id> --display-config` that the replaced
entrypoint is gone.

**The host fails on something else.** Deploy the previous image first (step 6), which brings the web
back. The apps with a new migration answer 503, and their image has no `down.sql` of it, so upload
the release's from a checkout of it, only its own when the list would hold more:

```shell
fly ssh sftp put --recursive --app cz-vednemesicnik apps/publikace/db/migrations /tmp/publikace-migrations
```

On the machine, in the app's folder and with `DATABASE_PATH` set as in step 5:

```shell
node_modules/.bin/remix db rollback --migrations /tmp/publikace-migrations --to <id>_<name> --dry-run
```

After the same command without `--dry-run`, `fly machine restart --app cz-vednemesicnik` starts the
app. The same way serves when the previous image was deployed before the migrations were reverted.

### When the backup is the better way

`down.sql` brings back the schema, not the data a migration dropped or rewrote. For such a
migration, or when its `down.sql` fails (it leaves that migration applied, and those after it
reverted), restore the app's `-pre-migration` backup in place of step 5
([_manual-database-restore.md](_manual-database-restore.md)), and go on with step 6 instead of the
restart that guide ends with.

Take the backup from the deploy of the release being undone, the oldest of several. A deploy that ran
twice took two, and the second may hold the new schema already, so before step 6
`node_modules/.bin/remix db status` has to show the release's migrations as `pending`.

It costs more than the revert: every write in that app since the deploy goes, not only what the
migrations added, and Žádosti's backup holds no donation request, no enrolment and no application for membership at all. For
Žádosti take the daily volume snapshot of before the deploy instead, when there is one:

1. Make a volume of it, named apart from the app's `data`, and mount it on a temporary machine. The
   app's image has `sqlite3`, but its own entrypoint would start a second copy of all seven apps, whose
   jobs send e-mails, so replace it and never mount the volume at `/data`:
   ```shell
   fly volumes create zadosti_rescue --app cz-vednemesicnik --region fra \
     --snapshot-id <id> --scheduled-snapshots=false
   fly machine run <image from step 1> --app cz-vednemesicnik --region fra \
     --volume zadosti_rescue:/rescue --entrypoint "sleep infinity"
   ```
   From here on, name the machine in every `fly ssh console` and `fly ssh sftp`
   (`--machine <machine-id>`), since the app has two.
2. On the temporary machine, read the database with
   `sqlite3 /rescue/zadosti.sqlite ".backup /tmp/zadosti.db"`, never by copying the file: the newest
   rows may still be in the `-wal` file beside it. The volume holds the other apps' databases too;
   leave them.
3. Take the copy over your computer to the app's machine and bring it back there with `.restore`, as
   the restore guide does. Take the folder `/rescue/zadosti-scans` over the same way to
   `/data/zadosti-scans`, before the restart: it holds the signed declarations, and an application
   without its file cannot be decided. Destroy the temporary machine, then go on with step 6.
4. Once the data is checked, destroy the volume and delete every copy, since they hold people's data
   past the day it is to be deleted.

This way has not been tried on Fly yet.

## Sign-in secrets

The primary sign-in methods (Google OAuth, magic link, passkeys) are **required
in production** — `initEnv` validates them at boot and fails fast if any secret
below is missing, so a broken method can't ship silently.

### Google OAuth (Workspace SSO)

From a Web OAuth client in Google Cloud Console. The redirect URI is derived from
`BASE_URL` (`…/administration/sign-in/google/callback`) and must be registered on
the client.

```shell
fly secrets set GOOGLE_CLIENT_ID="…" GOOGLE_CLIENT_SECRET="…" --app cz-vednemesicnik
```

### Magic-link email (Google Apps Script)

Magic-link sign-in needs the Google Apps Script web app credentials (see the
`SCRIPT__Auth__Magic_Link` repo). `GAS_MAGIC_LINK_SECRET` must equal the script's
`OWN_SECRET` property.

```shell
fly secrets set GAS_MAGIC_LINK_URL="https://script.google.com/macros/s/.../exec" GAS_MAGIC_LINK_SECRET="…" --app cz-vednemesicnik
```

### Account notices (Google Apps Script)

The invitation of a new user and the notice of an e-mail change (#770) go through
their own web app (see the `SCRIPT__Users__Notice_Send` repo; log 0037). Required in production — `initEnv`
fails at boot without it. `GAS_USERS_NOTICE_SECRET` must equal the script's
`OWN_SECRET` property.

```shell
fly secrets set GAS_USERS_NOTICE_URL="https://script.google.com/macros/s/.../exec" GAS_USERS_NOTICE_SECRET="…" --app cz-vednemesicnik
```

### Passkeys / WebAuthn (`RELYING_PARTY_*`)

Passkey sign-in needs the relying-party settings. They are **required in
production** — `initEnv` fails at boot if any is missing (empty values otherwise
break every passkey ceremony silently).

- `RELYING_PARTY_ID` — the domain only, no scheme or port. Use the registrable
  domain (`vednemesicnik.cz`) so passkeys work across subdomains.
- `RELYING_PARTY_ORIGIN` — the exact origin the browser sees (scheme + host +
  port), no trailing slash. Must match where the admin is actually served.
- `RELYING_PARTY_NAME` — display name shown in the authenticator prompt.

```shell
fly secrets set \
  RELYING_PARTY_ID="vednemesicnik.cz" \
  RELYING_PARTY_ORIGIN="https://vednemesicnik.cz" \
  RELYING_PARTY_NAME="Vedneměsíčník" \
  --app cz-vednemesicnik
```

> `RELYING_PARTY_ID` must equal the origin's domain or a registrable parent of
> it. Changing it later invalidates every already-registered passkey, so pick
> the registrable domain up front.

### Break-glass password (`ALLOW_PASSWORD_SIGN_IN`)

Password sign-in is a last-resort emergency path, disabled by default. It's a Fly
secret (not `fly.toml`) so it can be flipped with a restart instead of a redeploy.
Any value other than `true` — including unset — is disabled.

```shell
# Enable (e.g. magic-link/GAS is down and you need in)
fly secrets set ALLOW_PASSWORD_SIGN_IN=true --app cz-vednemesicnik

# Disable
fly secrets unset ALLOW_PASSWORD_SIGN_IN --app cz-vednemesicnik
```

The same switch opens the **emergency sign-in link** (#578) for whoever has no
password and no passkey outside Google. While it is on, an Owner or Administrator
issues the link on the user detail („⋯“ → *Vydat nouzový odkaz…*) for an account
they may edit — never their own and never the Owner's. The link works once, for
15 minutes; a new one replaces the previous one. Turning the switch off kills
every issued link. Procedure:

1. Verify the person's identity **in person or by a voice call** before issuing.
   A message or an e-mail is not enough.
2. Hand the link over by phone or in a chat tied to that person, never by e-mail.
3. The issuing is in the account's history, the sign-in in its attempts, both
   with the issuer's name. After signing in, Settings suggests a passkey — the
   way out of the next outage.

## The newsroom's roster from Publikace

The web's authors follow the newsroom's roster in Publikace (#1653). `ROSTER_SOURCE_URL`
(`https://publikace.vednemesicnik.cz`) is in the image. `ROSTER_SOURCE_SECRET` is optional: without
it the web asks nothing. It has the same value as Publikace's `PUBLIKACE_SOURCE_SECRET_WEB`, at least
32 characters.

Set it only once the roster in production has its people, and after the names of the web's authors
were aligned with it: the first run ties the present authors to the people by the name, and gives a
second, empty author to each person whose name it does not find. Look for guests too: one who shares
a name with somebody on the roster would be tied to them, so rename the guest first, and give them
their name back only once the person's own author has a bio, content or an account
([_author-roles-and-permissions.md](../apps/web/docs/_author-roles-and-permissions.md#the-newsrooms-roster)
says why, and has the way back). Set both in one `fly secrets set`, since with the web's alone
Publikace answers 404 and every run fails:

```shell
secret=$(pnpm -s secret:generate)
fly secrets set ROSTER_SOURCE_SECRET="$secret" PUBLIKACE_SOURCE_SECRET_WEB="$secret" --app cz-vednemesicnik
```

About a minute after the machine starts, `fly logs` has a `[roster]` line with the number of authors
changed, and the author list shows them under the filter _Soupiska redakce_.

`/editorial-board` shows the same people from the web's own database (#1654), so the release that
brings it waits until all of the above has run in production and the web's own author list, filtered by
_Soupiska redakce › V redakci_, names the same people as the live page. Somebody without a role is in
that filter and not on the page. Publikace's `/newsroom` does not stand in for the list, since it would
not show a sync that failed. Without a run the page says that the list could not be loaded.

## Client address behind Cloudflare

Behind Cloudflare, `Fly-Client-IP` holds the edge's address and the client's is in
`CF-Connecting-IP`. The origin `cz-vednemesicnik.fly.dev` is reachable directly, and anyone
can send that header there, so the app believes it only when the request carries the shared
secret that our Cloudflare zone adds (`getClientIp`, log 0058). Rate limits and the auth and
audit logs all read that address. Required: the app fails at boot without the secret.

1. Generate a value with `pnpm -s secret:generate` and store it on Fly, staged so nothing
   restarts. The next deploy picks it up.
   ```shell
   fly secrets set --stage CLOUDFLARE_ORIGIN_SECRET="…" --app cz-vednemesicnik
   ```
2. In Cloudflare: Rules → Transform Rules → Modify Request Header, set the static header
   `X-Origin-Secret` to the same value, only for the hostnames Fly serves:
   `http.host in {"vednemesicnik.cz" "www.vednemesicnik.cz"}`. On "all incoming requests" a
   proxied record pointing elsewhere would hand the secret to that server.

Keep Pseudo IPv4 on anything but "Overwrite Headers", and "Remove visitor IP headers" off: both
change `CF-Connecting-IP`.

If the rule and the secret differ, nothing breaks: limits and logs fall back to the edge's
address, and the limiter counts an IPv6 edge by its /64. To rotate, change both; requests in
between count the same way.

## Publikace

The host serves Publikace (`apps/publikace`) on `publikace.vednemesicnik.cz` from the same
machine and the same process as the web ([apps/publikace/docs/architecture.md](../apps/publikace/docs/architecture.md#the-stack-and-where-it-runs),
log 0092). Every variable of [apps/publikace/.env.example](../apps/publikace/.env.example) is set
as `PUBLIKACE_<name>`; the host hands it over without the prefix
(`server/app-environment.ts`) and adds its own `NODE_ENV`. A Publikace that cannot start
answers 503 on its hosts, and the web keeps serving.

**Not secret, in the image** (`docker/fly/Dockerfile`): `PUBLIKACE_APP_ORIGIN`,
`PUBLIKACE_AUTHORIZED_DOMAIN`, `PUBLIKACE_DATABASE_PATH` (`/data/publikace.sqlite`),
and `PUBLIKACE_DRIVE_ACCOUNT_EMAIL`.

**Secret, `fly secrets`**: `PUBLIKACE_GOOGLE_CLIENT_ID`, `PUBLIKACE_GOOGLE_CLIENT_SECRET`,
`PUBLIKACE_SESSION_SECRET`, `PUBLIKACE_INITIAL_ADMIN_EMAIL`, `PUBLIKACE_GAS_GROUP_MEMBERSHIP_URL`,
`PUBLIKACE_GAS_GROUP_MEMBERSHIP_SECRET`, `PUBLIKACE_DRIVE_TOKEN_KEY`, `PUBLIKACE_ISSUES_FOLDER_ID`,
`PUBLIKACE_ARTICLE_TEMPLATE_DOCUMENT_ID`, `PUBLIKACE_GAS_MAIL_SEND_URL`, `PUBLIKACE_GAS_MAIL_SEND_SECRET`
and `PUBLIKACE_ACTIVITY_LINK_SECRET` (`pnpm -s secret:generate`; a new one makes every link already sent
in the activity question's e-mails unusable). `PUBLIKACE_REGISTRY_SPREADSHEET_ID` is optional: without it only each issue's
Evidence is written. `PUBLIKACE_PUBLIC_MAIL_PER_DAY` keeps its default of 300 unless set.
`PUBLIKACE_GAS_MAIL_REPLY_CHECK_URL` and `PUBLIKACE_GAS_MAIL_REPLY_CHECK_SECRET` are the web app of
`SCRIPT__Mail__Reply_Check` under `publikace@` and its secret. They must be set before the release that carries
#1752 and #1599: without them Publikace starts, but reads no reply about artworks or final versions, which its log
and _Úlohy na pozadí_ say.

### Going live

Before the release that first carries Publikace:

1. **The shared drive _Publikace_**, new and empty, never the test one: sharing outside the
   organisation allowed, the issues folder `Vydání` shared once as _Každý, kdo má odkaz ·
   Přispěvatel_, and the app's own `Registr` in its root, a new spreadsheet apart from the
   scripts' Registr. Its IDs go into the secrets below. Its members:
   - the admin account, the only Manager, since a Manager can change the drive's sharing and
     cut a folder's inherited grant;
   - `publikace.app@` and `sefredaktorstvo@`, Content managers: the app creates and bins, and
     the editors-in-chief move what is in a print folder into pages for the graphic designer;
   - `vedeni@` and `korektura@`, Contributors, who edit but neither move nor bin.
2. **The OAuth client** of Publikace (its own, with the `drive` scope): add
   `https://publikace.vednemesicnik.cz/sign-in/google/callback` and
   `https://publikace.vednemesicnik.cz/settings/account/callback` to its redirect URIs, and
   enable the **Google Drive API**, the **Google Docs API** and the **Google Sheets API** in its
   Cloud project. The Docs API writes a new article's name into its Doc, the Sheets API the
   Registr and each Evidence; a missing one answers 403.
3. **DNS** in Cloudflare: `CNAME publikace → cz-vednemesicnik.fly.dev`, **DNS only**, not
   proxied. The other apps call its API from Fly's datacenter addresses, which the
   zone's bot protection answers with 403, and Publikace reads no client address.
4. **The certificate**, then wait for _Issued_:
   ```shell
   fly certs add publikace.vednemesicnik.cz --app cz-vednemesicnik
   fly certs show publikace.vednemesicnik.cz --app cz-vednemesicnik
   ```
5. **The secrets**, staged so nothing restarts; the release's deploy picks them up. Generate the
   session secret and the Drive key fresh:
   ```shell
   fly secrets set --stage --app cz-vednemesicnik \
     PUBLIKACE_SESSION_SECRET="$(pnpm -s secret:generate)" \
     PUBLIKACE_DRIVE_TOKEN_KEY="$(pnpm -s token:generate)" \
     PUBLIKACE_GOOGLE_CLIENT_ID="…" PUBLIKACE_GOOGLE_CLIENT_SECRET="…" …
   ```
6. **The database starts empty** at `/data/publikace.sqlite`; the first administrator is
   `PUBLIKACE_INITIAL_ADMIN_EMAIL`, read while the access list has no named account.

After the deploy, whose second smoke test asks `/sign-in` on Publikace's certificate through the
Fly origin (`--connect-to`, so it never meets Cloudflare):

1. Sign in, connect `publikace.app@` in Nastavení, and fill Přístup and Korektura.
2. The background jobs start by themselves with the app. The old scripts under `publikace@`
   (`Approval_Send`, `Artwork_Upload`, `Designer_Handoff`, `Comment_Digest`) keep their triggers
   for the issues made before the app, until none of them is open. A `publikace@` trigger is
   deleted the same day only when that same script moves to `publikace.app@`.
3. A proofreader in the group of Nastavení › Korektura signs in and sees `/proofreading`.

A local Publikace never writes the real Registr: each write puts the app's whole list from one
database, so a local `.env` names the `Registr` in the root of _Publikace (test)_.

## Žádosti

The host serves Žádosti (`apps/zadosti`) on `zadosti.vednemesicnik.cz` from the same machine and the
same process, as it serves Publikace
([apps/zadosti/docs/architecture.md](../apps/zadosti/docs/architecture.md#the-stack-and-where-it-runs),
log 0109). Every variable of [apps/zadosti/.env.example](../apps/zadosti/.env.example) is set as
`ZADOSTI_<name>`; the host hands it over without the prefix (`server/app-environment.ts`) and adds
its own `NODE_ENV`. An Žádosti that cannot start answers 503 on its hosts, and the web and
Publikace keep serving. After every deploy a third smoke test asks `/sign-in` on Žádosti's
certificate through the Fly origin, as the one for Publikace does.

**Not secret, in the image** (`docker/fly/Dockerfile`): `ZADOSTI_APP_ORIGIN`,
`ZADOSTI_AUTHORIZED_DOMAIN`, `ZADOSTI_DATABASE_PATH` (`/data/zadosti.sqlite`) and
`ZADOSTI_APP_ACCOUNT_EMAIL`.

**Secret, `fly secrets`, set at the go-live**: `ZADOSTI_GOOGLE_CLIENT_ID`,
`ZADOSTI_GOOGLE_CLIENT_SECRET`, `ZADOSTI_SESSION_SECRET`, `ZADOSTI_ADMIN_EMAIL`, `ZADOSTI_GAS_MAIL_SEND_URL`,
`ZADOSTI_GAS_MAIL_SEND_SECRET`, and `ZADOSTI_TOKEN_KEY`, `ZADOSTI_MEMBERSHIP_FOLDER_ID` and
`ZADOSTI_MEMBERSHIP_SPREADSHEET_ID` (§ The app's account), all required in production, and `ZADOSTI_PUBLIC_MAIL_PER_DAY`
keeps its default of 100 unless set. **Until they are set, Žádosti's start is refused and
`zadosti.vednemesicnik.cz` answers 503**, with one `[zadosti] the start failed` line in the log and one Sentry event (`app: zadosti`, `area: startup`) at each machine start.
`ZADOSTI_SOURCE_SECRET_PORTAL` is optional: it turns on the answer to Portál's question
(`/api/v1/portal/waiting`), the same value as Portál's `PORTAL_SOURCE_SECRET_ZADOSTI`, at least 32
characters, and without it the path answers 404 (§ Portál).
`ZADOSTI_GAS_GROUP_MEMBERSHIP_URL` and `ZADOSTI_GAS_GROUP_MEMBERSHIP_SECRET` are optional and set
together: the membership script's `/exec` URL and its shared secret, as Publikace's and Portál's
are. Without them the account requests are decided by `ZADOSTI_ADMIN_EMAIL` alone and Settings
sets no group; with them a kind's group decides its requests, and Settings takes any group of the
domain.
`ZADOSTI_ROSTER_SOURCE_URL` (`https://publikace.vednemesicnik.cz`) and
`ZADOSTI_ROSTER_SOURCE_SECRET` are optional and set together: they make Žádosti take enrolments to
the newsroom, and the secret is the same value as Publikace's `PUBLIKACE_SOURCE_SECRET_ZADOSTI`, at
least 32 characters. Both apps get it in one command, so that neither refuses the other's signature:

```bash
secret=$(pnpm -s secret:generate)
fly secrets set ZADOSTI_ROSTER_SOURCE_URL=https://publikace.vednemesicnik.cz ZADOSTI_ROSTER_SOURCE_SECRET="$secret" PUBLIKACE_SOURCE_SECRET_ZADOSTI="$secret" --app cz-vednemesicnik
```

The form still answers 404 after that: it opens when the administrator gives the enrolments their
group in Žádosti's Settings. That group must take mail from `zadosti@`, which sends it the notices.
It need not take mail from outside the domain: the people it accepts or refuses answer to `redakce@`.

### Before the go-live

Hand steps, once, in any order before the release that turns Žádosti on:

1. **DNS** in Cloudflare: `CNAME zadosti → cz-vednemesicnik.fly.dev`, **DNS only**, not proxied,
   as Publikace's: other apps' servers call its status API, and the zone's bot protection
   answers datacenter addresses with 403.
2. **The certificate**, then wait for _Issued_:
   ```shell
   fly certs add zadosti.vednemesicnik.cz --app cz-vednemesicnik
   fly certs show zadosti.vednemesicnik.cz --app cz-vednemesicnik
   ```
3. **The OAuth client** in Google Cloud: Žádosti's own in the `vednemesicnik.cz` Workspace,
   consent screen _Internal_, never Publikace's, with the authorised redirect URI
   `https://zadosti.vednemesicnik.cz/sign-in/google/callback`. #1227 registered it there, #1263
   moved it under `/admin`, and #1586 moved it back when the app came to be signed in from its
   root: the new URI is added before that deploy, and the `/admin/…` one removed after it.

The go-live itself (the secrets, the deploy's smoke test and the gate's removal) is the last
step of the epic #1174. **The database starts empty** at `/data/zadosti.sqlite` at Žádosti's first
start.

Žádosti went live as Účty on `ucty.vednemesicnik.cz` with `UCTY_` variables and was renamed in
#1585, released on 20 Dec 2026: the database moved to `/data/zadosti.sqlite` at the first start,
and the `UCTY_` secrets, the `ucty` CNAME, its certificate and its redirect URI are gone. Nothing
serves `ucty.vednemesicnik.cz`, and an image from before the rename no longer starts: it finds
neither its secrets nor its file.

After the deploy, the round trip in production:

1. Sign in at `https://zadosti.vednemesicnik.cz` as `ZADOSTI_ADMIN_EMAIL`.
2. Send a request from an address outside the domain and enter the code the e-mail brings.
3. The notice reaches `ZADOSTI_ADMIN_EMAIL`, and the request waits in the list.
4. Decide it, and the applicant gets the e-mail about the decision.

### The mailbox

Žádosti sends every e-mail from its own mailbox, `zadosti@vednemesicnik.cz`, through
`SCRIPT__Mail__Send` deployed under it, as the sender _Žádosti Vedneměsíčník_. `ZADOSTI_GAS_MAIL_SEND_URL`
is that deployment's `/exec` and `ZADOSTI_GAS_MAIL_SEND_SECRET` its shared secret; the variables'
names did not change when Žádosti moved off `oznameni@`'s mail service (#1288). To set it up:

1. **The mailbox**: the user `zadosti@` in the Admin console, holding nothing but its Mailer, as
   `publikace@` and `schuzky@` do. `zadosti.app@` is a different account and never sends mail.
2. **The Mailer**: deploy `SCRIPT__Mail__Send` under `zadosti@` as a new web app with a fresh
   secret, recipients off the domain allowed (the applicants' addresses).
3. **The secrets**, which restart the machine:
   ```shell
   fly secrets set --app cz-vednemesicnik \
     ZADOSTI_GAS_MAIL_SEND_URL="https://script.google.com/macros/s/…/exec" \
     ZADOSTI_GAS_MAIL_SEND_SECRET="…"
   ```
4. **The round trip** above; the code's e-mail comes from `zadosti@`.

### The app's account

Žádosti files an admission to the association as `zadosti.app@vednemesicnik.cz`
(`ZADOSTI_APP_ACCOUNT_EMAIL`, in the image). Žádosti does not start without the
variables of steps 4 and 5, so these steps by hand come **before** the release that carries #1803:

1. **The account**: the user `zadosti.app@` in the Admin console, with 2-step verification and no
   administrator's role.
2. **The shared drive** _Spolek – členství_: add it as a **Contributor**, and to no other drive. Create
   the members' sheet _Členové spolku_ on it, with the tab and the columns described below. A sheet or a
   folder made there by hand may be open to everybody in the domain who has its link: in its sharing
   set **Restricted**, on the sheet, on the folder of the declarations and on any year's folder in it.
3. **The OAuth client** of Žádosti: in its Google Cloud project enable the **Drive API** and the
   **Sheets API**, add the scope `https://www.googleapis.com/auth/drive` to the Internal consent
   screen, and add the redirect URI
   `https://zadosti.vednemesicnik.cz/settings/account/callback`.
4. **The key of its token**, which restarts the machine:
   ```bash
   fly secrets set ZADOSTI_TOKEN_KEY="$(pnpm -s token:generate)" --app cz-vednemesicnik
   ```

5. **Where the register is**: the ID of the drive's folder that holds a folder for each year, and the ID
   of the sheet _Členové spolku_, each copied from its address (what follows `/folders/`, or stands
   between `/d/` and `/edit`). They are not secret, but the repository is public:
   ```bash
   fly secrets set ZADOSTI_MEMBERSHIP_FOLDER_ID="<folder>" ZADOSTI_MEMBERSHIP_SPREADSHEET_ID="<sheet>" --app cz-vednemesicnik
   ```

The sheet's tab is _Členové_, and its first row holds the names of the columns, in any order: _Jméno_,
_Příjmení_, _Datum narození_, _Adresa_, _E-mail_, _Telefon_, _Člen od_, _Podepsané prohlášení_ and
_Členství ukončeno_. The app fills all but the last one, which is for people, and refuses every admission
while one of those eight is missing or renamed. A column of your own does no harm.

A phone is written without spaces and with its country code, `+420604123456`, by the app and by people.
Typing one by hand, start with an apostrophe, `'+420604123456`: Google Sheets takes a leading `+` for a
formula even in a column of plain text. The apostrophe isn't shown.

People write into the same sheet: members from before the app, corrections, the end of a membership. Any
cell of such a row may stay empty; the app adds its own rows below and never changes one it did not write.
Don't fill empty rows with checkboxes or formulas in advance, since a row that shows anything counts as
the last one.

The sheet has a second tab, _Seznam_, whose formula lists the first name and surname of everybody without
_Členství ukončeno_. A separate sheet, _Seznam členů spolku_, reads that tab and is open to the domain for
reading; nothing else of a member may get there. The app knows of neither.

- **Only the drive's members may edit _Seznam členů spolku_.** `IMPORTRANGE` is allowed for the whole source
  sheet, so whoever may edit the open one could pull addresses and birth dates into it. Readers can't.
- **The formula takes whole columns** (`'Členové'!A:A`) and leaves the header out by a condition. A range from
  the second row would miss a member: the first one the app writes is inserted as row 2, which pushes the
  range down.
- **It refers to the columns directly**, as `FILTER` does, never by a letter inside the text of a `QUERY`: a
  moved column would then show another one's data to the whole domain. After moving a column, look at the list.

After that release:

1. **Connect the account**: sign in as `ZADOSTI_ADMIN_EMAIL`, Settings › _Účty aplikace Žádosti_, _Připojit
   účet_, and choose `zadosti.app@` in Google. A changed key disconnects the account, which is then
   connected again.
2. **Open the form**: Settings › _Přihlášky do spolku_, set the group that decides them. It must take mail
   from `zadosti@`. Until then `/form/membership` answers 404, and so does the web's old address, which
   leads there.
3. **Delete the web's old secrets once going back to the image before this release is ruled out**: its web
   refuses to start without them. The script they name was retired on 25 Dec 2026 (#1809), so after going
   back the web's old form would not send until the script is deployed again.
   ```bash
   fly secrets unset GAS_MEMBERSHIP_URL GAS_MEMBERSHIP_SECRET MEMBERSHIP_VERIFICATION_SECRET --app cz-vednemesicnik
   ```

## Schůzky

The host serves Schůzky (`apps/schuzky`) on `schuzky.vednemesicnik.cz` from the same machine and
the same process, as it serves Žádosti
([apps/schuzky/docs/architecture.md](../apps/schuzky/docs/architecture.md#the-stack), log 0109).
Every variable of [apps/schuzky/.env.example](../apps/schuzky/.env.example) is set as
`SCHUZKY_<name>`; the host hands it over without the prefix and adds its own `NODE_ENV`. A Schůzky
that cannot start answers 503 on its hosts, and the others keep serving. After every deploy a
fourth smoke test asks `/sign-in` on Schůzky's certificate through the Fly origin, as the ones for
Publikace and Žádosti do, so a Schůzky that cannot start fails the deploy.

**Not secret, in the image** (`docker/fly/Dockerfile`): `SCHUZKY_APP_ORIGIN`,
`SCHUZKY_AUTHORIZED_DOMAIN`, `SCHUZKY_DATABASE_PATH` (`/data/schuzky.sqlite`),
`SCHUZKY_APP_ACCOUNT_EMAIL` (`schuzky.app@vednemesicnik.cz`) and `SCHUZKY_ZADOSTI_ORIGIN`.

**Secret, `fly secrets`, set at the production setup**: `SCHUZKY_GOOGLE_CLIENT_ID`,
`SCHUZKY_GOOGLE_CLIENT_SECRET`, `SCHUZKY_SESSION_SECRET`, `SCHUZKY_TOKEN_KEY`,
`SCHUZKY_GAS_GROUP_MEMBERSHIP_URL`, `SCHUZKY_GAS_GROUP_MEMBERSHIP_SECRET`,
`SCHUZKY_GAS_MAIL_SEND_URL` and `SCHUZKY_GAS_MAIL_SEND_SECRET`, all required in production;
`SCHUZKY_INITIAL_ADMIN_EMAIL` is required at the first start, while Schůzky has no
administrator, and read only then; `SCHUZKY_ZADOSTI_STATUS_SECRET` is optional and, when set, the
same value as Žádosti's `ZADOSTI_STATUS_SECRET_SCHUZKY`; `SCHUZKY_SOURCE_SECRET_PORTAL` is optional and
turns on Portál's question of what waits (§ Portál below). **Until they are set, Schůzky's start is
refused and `schuzky.vednemesicnik.cz` answers 503**, with one `[schuzky]` line in the log and
one Sentry event (`app: schuzky`, `area: startup`) at each machine start. **The database starts
empty** at `/data/schuzky.sqlite` at Schůzky's first start.

### Before the go-live

Hand steps, once, in any order:

1. **DNS** in Cloudflare: `CNAME schuzky → cz-vednemesicnik.fly.dev`, **DNS only**, not
   proxied. _Poslat odkaz znovu_ limits requests per address read from `Fly-Client-IP`, which is
   the visitor only while Cloudflare does not proxy the record; proxied, every visitor would be
   one Cloudflare address and the limit would lock everybody out at once.
2. **The certificate**, then wait for _Issued_:
   ```shell
   fly certs add schuzky.vednemesicnik.cz --app cz-vednemesicnik
   fly certs show schuzky.vednemesicnik.cz --app cz-vednemesicnik
   ```

The production setup itself (the OAuth client, the Workspace steps of
[apps/schuzky/docs/google-workspace.md](../apps/schuzky/docs/google-workspace.md) § Admin console
checklist, the secrets) is #1467, and the go-live (the gate's removal, the deploy's smoke test
and the steps below) is #1468, the last steps of the epic #1303.

### After the first deploy

What the gate hid until `schuzky-v1.0.0`, once, in production:

1. Sign in at `https://schuzky.vednemesicnik.cz` as `SCHUZKY_INITIAL_ADMIN_EMAIL`, the first
   administrator.
2. Settings › _Účty Schůzek_: connect `schuzky.app@vednemesicnik.cz` and give its consent.
3. _Kalendář spolku_: pick the calendar of `schuzky@`, _Schůzky Vedneměsíčník_.
4. _Skupiny k pozvání_: list the groups a meeting may invite; _Přístup_: list the organiser groups
   (`vsichni@`).

Then the round trip:

1. Create a meeting with two or three dates, inviting a member on the domain and a guest outside
   it. Name it as a test and invite only people who take part in the test: once cancelled, it stays
   in their archive until the retention deletes it 12 months later, and the app cannot delete it
   sooner.
2. The member votes signed in; the guest votes through the link from the invitation.
3. Confirm a date: the event with Meet appears in that calendar, and the guest gets Google's
   invitation from `schuzky@`, or the event straight in their Google Calendar.
4. In Gmail, read one e-mail of each kind from `schuzky@`.
5. Cancel the meeting with its event, so the test leaves nothing in the calendar.

### The mailbox

Schůzky sends every e-mail from its own mailbox, `schuzky@vednemesicnik.cz`, through
`SCRIPT__Mail__Send` deployed under it; the app names the sender itself, _Schůzky
Vedneměsíčník_. `SCHUZKY_GAS_MAIL_SEND_URL` is that deployment's `/exec` and
`SCHUZKY_GAS_MAIL_SEND_SECRET` its shared secret. To set it up:

1. **The mailbox**: the user `schuzky@` in the Admin console, holding nothing but its Mailer and the
   calendar of the confirmed meetings.
   `schuzky.app@` is a different account and never sends mail.
2. **The Mailer**: deploy `SCRIPT__Mail__Send` under `schuzky@` as a new web app with a fresh
   secret, recipients off the domain allowed (the guests' addresses), in a version that keeps an
   idempotency key for 3 days (vednemesicnik/SCRIPT\_\_Mail\_\_Send#64): the morning reminders
   repeat a key the next day.
3. **The secrets**, which restart the machine:
   ```shell
   fly secrets set --app cz-vednemesicnik \
     SCHUZKY_GAS_MAIL_SEND_URL="https://script.google.com/macros/s/…/exec" \
     SCHUZKY_GAS_MAIL_SEND_SECRET="…"
   ```
4. **One real e-mail of each kind**, read in Gmail, from `schuzky@`.

## Portál

The host serves Portál (`apps/portal`) on `portal.vednemesicnik.cz` from the same machine and the
same process, as it serves Schůzky
([apps/portal/docs/architecture.md](../apps/portal/docs/architecture.md#the-stack-and-where-it-runs)).
Every variable of [apps/portal/.env.example](../apps/portal/.env.example) is set as
`PORTAL_<name>`; the host hands it over without the prefix and adds its own `NODE_ENV`. A Portál
that cannot start answers 503 on its hosts, and the others keep serving. After every deploy a
fifth smoke test asks `/sign-in` and `/manual` on Portál's certificate through the Fly origin, as
the ones for Publikace, Žádosti and Schůzky do, so a Portál that cannot start fails the deploy.

**Not secret, in the image** (`docker/fly/Dockerfile`): `PORTAL_APP_ORIGIN`,
`PORTAL_AUTHORIZED_DOMAIN`, `PORTAL_DATABASE_PATH` (`/data/portal.sqlite`),
`PORTAL_SOURCE_URL_PUBLIKACE` (`https://publikace.vednemesicnik.cz`), `PORTAL_SOURCE_URL_ZADOSTI`
(`https://zadosti.vednemesicnik.cz`), `PORTAL_SOURCE_URL_SCHUZKY`
(`https://schuzky.vednemesicnik.cz`) and `PORTAL_SOURCE_URL_UKOLY`
(`https://ukoly.vednemesicnik.cz`). Portál asks each source at its address over the network, as
Schůzky asks Žádosti: every app's record is DNS only, so the call reaches its certificate through
Fly's edge and never meets Cloudflare's bot protection (log 0170).
The first production call is the first proof that the machine reaches its own app this way;
Publikace's card after the first deploy checks it (§ After the first deploy below).

**Secret, `fly secrets`, set at the production setup** (#1508): `PORTAL_GOOGLE_CLIENT_ID`,
`PORTAL_GOOGLE_CLIENT_SECRET`, `PORTAL_SESSION_SECRET`, `PORTAL_GAS_GROUP_MEMBERSHIP_URL` and
`PORTAL_GAS_GROUP_MEMBERSHIP_SECRET`, all required in production; `PORTAL_INITIAL_ADMIN_EMAIL` is
required at the first start, while Portál has no administrator, and read only then.
**Until they are set, Portál's start is refused and `portal.vednemesicnik.cz` answers 503**, with
one `[portal]` line in the log and one Sentry event (`app: portal`, `area: startup`) at each
machine start. **The database starts empty** at `/data/portal.sqlite` at Portál's first start.

**Secret and optional, one pair per source:** each turns a source's cards on, and Portál starts
without them. `PORTAL_SOURCE_SECRET_PUBLIKACE` turns Publikace's cards on, the same value as
Publikace's `PUBLIKACE_SOURCE_SECRET_PORTAL`, at least 32 characters: set both in one
`fly secrets set`, since with Portál's alone Publikace answers 404 and Portál pauses the source a
minute at a time. `PORTAL_SOURCE_SECRET_ZADOSTI` turns Žádosti's card on for its administrator the same
way, with Žádosti's `ZADOSTI_SOURCE_SECRET_PORTAL`:

```shell
secret=$(pnpm -s secret:generate)
fly secrets set PORTAL_SOURCE_SECRET_ZADOSTI="$secret" ZADOSTI_SOURCE_SECRET_PORTAL="$secret" --app cz-vednemesicnik
```

`PORTAL_SOURCE_SECRET_SCHUZKY` turns Schůzky's card on (#1568) the same way, with Schůzky's
`SCHUZKY_SOURCE_SECRET_PORTAL`:

```shell
secret=$(pnpm -s secret:generate)
fly secrets set PORTAL_SOURCE_SECRET_SCHUZKY="$secret" SCHUZKY_SOURCE_SECRET_PORTAL="$secret" --app cz-vednemesicnik
```

Then sign in to Portál as somebody a meeting in Schůzky waits for: the card _Schůzky k vyřízení_
counts it.

`PORTAL_SOURCE_SECRET_UKOLY` turns Úkoly's two cards on (#1853), with Úkoly's
`UKOLY_SOURCE_SECRET_PORTAL`. **This pair goes live with `ukoly-v1.0.0`** (#1856), whose image is the
first in which Úkoly answers:

- **never before `PORTAL_SOURCE_URL_UKOLY` is in the running image** (#1854): a secret without its
  address refuses Portál's start, so `portal.vednemesicnik.cz` answers 503 and a deploy of an image
  still without the address fails on its smoke test;
- **never while an image from before `ukoly-v1.0.0` runs**: Úkoly answers 404 there, so Portál logs a
  failure and pauses the source a minute at a time.

For both reasons, unset `PORTAL_SOURCE_SECRET_UKOLY` before going back to such an image
(§ Rolling back, step 6).

Either stage both right before that release merges, so that its deploy picks them up, or set them
after it without `--stage`. A staged secret goes live with any start or update of the machine, a
restart or another `fly secrets set` included, so stage these last, right before the merge:

```shell
secret=$(pnpm -s secret:generate)
fly secrets set --stage PORTAL_SOURCE_SECRET_UKOLY="$secret" UKOLY_SOURCE_SECRET_PORTAL="$secret" --app cz-vednemesicnik
```

Then sign in to Portál as somebody with a task in Úkoly: the cards _Moje úkoly_ and _Volné úkoly_
count what Úkoly shows them.

### Before the go-live

Hand steps, once, the first two in any order, all three before the release carrying #1508 merges
into `main`, whose smoke test fails the deploy on a Portál that cannot start:

1. **DNS** in Cloudflare: `CNAME portal → cz-vednemesicnik.fly.dev`, **DNS only**, not proxied,
   as every app's record is, so that Fly issues the certificate itself and `Fly-Client-IP` is the
   visitor's address.
2. **The certificate**, then wait for _Issued_:
   ```shell
   fly certs add portal.vednemesicnik.cz --app cz-vednemesicnik
   fly certs show portal.vednemesicnik.cz --app cz-vednemesicnik
   ```
3. **The secrets**: the five required `PORTAL_*`, `PORTAL_INITIAL_ADMIN_EMAIL`, and
   `PORTAL_SOURCE_SECRET_PUBLIKACE` with `PUBLIKACE_SOURCE_SECRET_PORTAL` in one `fly secrets set`.
   With them set, Portál starts, and its gate still answers 404 on `/sign-in` until that release.

The production setup itself (the OAuth client and the secrets) and the go-live (the gate's
removal, the deploy's smoke test and the steps below) are #1508, the last step of the epic #1497.

### After the first deploy

What the gate hid until `portal-v1.0.0`, once, in production:

1. Sign in at `https://portal.vednemesicnik.cz` as `PORTAL_INITIAL_ADMIN_EMAIL`, the first
   administrator.
2. Settings: the sections _Členstvo spolku_ (the group `vsichni@`), _Šéfredaktorstvo_
   (`sefredaktorstvo@`), _Vedení spolku_ (`vedeni@`) and _Korektura_ (`korektura@`); mark
   _Členstvo spolku_ as the section whose members keep the links, and set the order. The names went through the copywriter.
3. On `/links`, put the links of each section and of _Pro všechny_ in place.
4. Make sure Publikace has an issue in progress, then sign in as an editor-in-chief: its card
   shows on the overview. On a first deploy a failing source shows no card at all, since nothing
   of it has been kept yet. So if no card shows while `https://publikace.vednemesicnik.cz/sign-in`
   answers, read the `[sources]` lines in the log (`fly logs --app cz-vednemesicnik`). The
   fallback is the in-process fetch log 0170 describes.

## Úkoly

The host serves Úkoly (`apps/ukoly`) on `ukoly.vednemesicnik.cz` from the same machine and the same
process, as it serves Portál
([apps/ukoly/docs/architecture.md](../apps/ukoly/docs/architecture.md#the-stack-and-where-it-runs)).
Every variable of [apps/ukoly/.env.example](../apps/ukoly/.env.example) is set as `UKOLY_<name>`; the
host hands it over without the prefix and adds its own `NODE_ENV`. An Úkoly that cannot start answers
503 on its hosts, and the others keep serving. After every deploy a sixth smoke test asks `/sign-in`
and `/manual` on Úkoly's certificate through the Fly origin, as the one for Portál does, so an Úkoly
that cannot start fails the deploy.

**Not secret, in the image** (`docker/fly/Dockerfile`): `UKOLY_APP_ORIGIN`, `UKOLY_AUTHORIZED_DOMAIN`
and `UKOLY_DATABASE_PATH` (`/data/ukoly.sqlite`).

**Secret, `fly secrets`, set at the production setup** (#1856): `UKOLY_GOOGLE_CLIENT_ID`,
`UKOLY_GOOGLE_CLIENT_SECRET`, `UKOLY_SESSION_SECRET`, `UKOLY_GAS_GROUP_MEMBERSHIP_URL` and
`UKOLY_GAS_GROUP_MEMBERSHIP_SECRET`, all required in production; `UKOLY_INITIAL_ADMIN_EMAIL` is
required at the first start, while Úkoly has no administrator, and read only then.
`UKOLY_SOURCE_SECRET_PORTAL` is optional: without it `/api/v1/portal/waiting` answers 404 and Portál
has no card of Úkoly. **Set it only with Portál's half**, as § Portál above says.

**Until the required secrets are set, `ukoly.vednemesicnik.cz` answers 503.** The start is refused
before anything is opened, so there is no database, no migration runs and the backup skips Úkoly with
a line. Each machine start leaves one `[ukoly]` line in the log and one Sentry event (`app: ukoly`,
`area: startup`).

**The database is created by the restart that brings the secrets, not by a deploy.** It starts empty at
`/data/ukoly.sqlite`, and every migration in the running image is applied then. From that moment it is
in every backup, and a release that adds a migration of Úkoly is rolled back like any other app's. An
image from before #1854 does not know Úkoly: it answers 404 on its host and leaves the file alone.

### Before the go-live

Hand steps, once, all three before the release carrying #1856 merges into `main`, whose smoke test
fails the deploy on an Úkoly that cannot start. The first two can be done at any time:

1. **DNS** in Cloudflare: `CNAME ukoly → cz-vednemesicnik.fly.dev`, **DNS only**, not proxied, as every
   app's record is, so that Fly issues the certificate itself and Portál reaches Úkoly without meeting
   Cloudflare's bot protection.
2. **The certificate**, then wait for _Issued_:
   ```shell
   fly certs add ukoly.vednemesicnik.cz --app cz-vednemesicnik
   fly certs show ukoly.vednemesicnik.cz --app cz-vednemesicnik
   ```
3. **The secrets**: the five required `UKOLY_*` and `UKOLY_INITIAL_ADMIN_EMAIL` in one
   `fly secrets set`, once an image with Úkoly runs (#1854). Without the first administrator's address
   the database is created but the start is still refused. With them set, the log has no `[ukoly]` line,
   and `/sign-in` answers 404 from the release gate until that release; a 503 means that something is
   missing. From this restart on Úkoly runs beside the other apps, so look at the machine's memory now:
   the production image tried with 1 GB used about 497 MB with Úkoly and 454 MB without it.

The pair with Portál comes last, right before the merge (§ Portál above). The production setup itself
(the OAuth client and the secrets) and the go-live (the gate's removal, the deploy's smoke test, the
pair with Portál and the steps below) are #1856 and the epic #1842.

### After the first deploy

What the gate hid until `ukoly-v1.0.0`, once, in production:

1. Sign in at `https://ukoly.vednemesicnik.cz` as `UKOLY_INITIAL_ADMIN_EMAIL`, the first administrator.
2. Settings: the boards _Spolek_ (the group `vsichni@`) and _Redakce_ (`redakce@`). A
   board's key, part of its address, is given once and never changes.
3. As a member of a board's group, add a task, take it on, start it and finish it: it stands in
   _Hotovo_, and in the archive 30 days later. Somebody signed in who is neither in the group nor an
   administrator gets 404 for the board's address and the task's; an administrator reads every board.
4. With the pair of secrets set, open Portál as somebody with a task taken on: _Moje úkoly_ and _Volné
   úkoly_ show the same counts as Úkoly. A failing source shows no card at all before its first answer, so
   if none shows, read the `[sources]` lines in the log (`fly logs --app cz-vednemesicnik`).
5. Open `/manual` without a session, on a computer and on a phone.
6. Look at the machine's memory again, now that people use Úkoly.

The nightly deletion starts with the app and needs no step. It writes to the log, and to Sentry, only
when it fails: `[jobs] Tasks, people or sessions past their time may still be in the database`.

## Fakturace

The host serves Fakturace (`apps/fakturace`) on `fakturace.vednemesicnik.cz` from the same machine and
the same process, as it serves Úkoly
([apps/fakturace/docs/architecture.md](../apps/fakturace/docs/architecture.md#the-stack-and-where-it-runs)).
Every variable of [apps/fakturace/.env.example](../apps/fakturace/.env.example) is set as
`FAKTURACE_<name>`; the host hands it over without the prefix and adds its own `NODE_ENV`. A Fakturace
that cannot start answers 503 on its hosts, and the others keep serving.

**It stands behind its release gate until `fakturace-v1.0.0`** (#1956): every path answers a bare 404
and no job runs, so no standing order issues an invoice beside the old script. The deploy has no smoke
test of it yet, since one would fail every release until the secrets are set; #1956 adds it.

**Not secret, in the image** (`docker/fly/Dockerfile`), nothing to set: `FAKTURACE_APP_ORIGIN`,
`FAKTURACE_AUTHORIZED_DOMAIN`, `FAKTURACE_DATABASE_PATH` (`/data/fakturace.sqlite`) and
`FAKTURACE_APP_ACCOUNT_EMAIL` (`fakturace.app@vednemesicnik.cz`).

**Set with `fly secrets`**:

| Variable | What it is | Where the value comes from |
| --- | --- | --- |
| `FAKTURACE_INITIAL_ADMIN_EMAIL` | the first administrator, who adds the groups whose members get in; needed only by a start without an administrator in the database. No secret, but it names a person and the repository is public | that person's address on the domain |
| `FAKTURACE_GOOGLE_CLIENT_ID`, `FAKTURACE_GOOGLE_CLIENT_SECRET` | the OAuth client of the sign-in and of the app's account | the client in Google Cloud (step 1 below) |
| `FAKTURACE_SESSION_SECRET` | signs the session cookie | `pnpm -s secret:generate` |
| `FAKTURACE_TOKEN_KEY` | encrypts the account's token in the database; a changed one disconnects the account | `pnpm -s token:generate` |
| `FAKTURACE_GAS_GROUP_MEMBERSHIP_URL`, `…_SECRET` | whether an account is in a group | the `/exec` address and the shared secret of `SCRIPT__Auth__Group_Membership`, the same two as in the other apps |
| `FAKTURACE_GAS_INVOICE_PDF_URL`, `…_SECRET` | turns an invoice into a PDF and files it | the `/exec` address and the property `OWN_SECRET` of `SCRIPT__Drive__Invoice_Pdf` |
| `FAKTURACE_GAS_MAIL_SEND_URL`, `…_SECRET` | sends an invoice | the same of `SCRIPT__Mail__Send` deployed under `fakturace@` |
| `FAKTURACE_GAS_MAIL_BOUNCES_URL`, `…_SECRET` | finds the invoices that came back. **Optional**: without both only the job _Nedoručené e‑maily_ fails | the same of `SCRIPT__Mail__Bounces` deployed under `fakturace@` |
| `FAKTURACE_ACCOUNTING_SPREADSHEET_ID` | the accountant's sheet. **Optional**: without it only the job _Tabulka pro účetní_ fails | the sheet's address, between `/d/` and `/edit`; it is also in the `config.gs` of `SCRIPT__Sheets__Accounting_Export`, `CONFIG.spreadsheetId` |

**Until the required ones are set, `fakturace.vednemesicnik.cz` answers 503.** The start is refused before
anything is opened, so there is no database, no migration runs and both backups skip Fakturace with a
line. Each machine start leaves one `[fakturace]` line in the log, which names the first one missing, and one
Sentry event (`app: fakturace`, `area: startup`).

**The database is created by the first start with them.** It starts empty at
`/data/fakturace.sqlite`, and every migration in the running image is applied then. From that moment it
is in every backup and in a nightly one of its own
([\_manual-database-backup.md](_manual-database-backup.md#the-nightly-backup-of-fakturace)), and a release
that adds a migration of Fakturace is rolled back like any other app's. An image from before #1953 does
not know Fakturace: it answers 404 on its host and leaves the file alone. The nightly backup then fails,
since it looks for the database by a variable that image does not have.

### Before the test release

Hand steps, once, all three before the release merges into `main`. The first two can be done at any time:

1. **The OAuth client** in Google Cloud: a new **Internal** web client for Fakturace alone, with the
   redirect address `https://fakturace.vednemesicnik.cz/sign-in/google/callback`. For the app's account
   the same client needs a second redirect address,
   `https://fakturace.vednemesicnik.cz/settings/account/callback`, the scope
   `https://www.googleapis.com/auth/spreadsheets` on its Internal consent screen, and the **Google
   Sheets API** enabled in its project.
2. **DNS** in Cloudflare: `CNAME fakturace → cz-vednemesicnik.fly.dev`, **DNS only**, not proxied, so
   that Fly issues the certificate itself. Then the certificate, until it says _Issued_:
   ```shell
   fly certs add fakturace.vednemesicnik.cz --app cz-vednemesicnik
   fly certs show fakturace.vednemesicnik.cz --app cz-vednemesicnik
   ```
3. **The 14 values above**, staged, so that nothing restarts and the release's own deploy applies them:
   ```shell
   fly secrets set --stage FAKTURACE_<name>=… --app cz-vednemesicnik
   fly secrets list --app cz-vednemesicnik
   ```
   Any deploy applies staged secrets, a hotfix's too. Over an image from before #1953 they do nothing.

### The app's account, the mailbox and the shared drive

Two accounts of the domain, both without an administrator's role and with 2-step verification.
Steps 1 to 3 can be done at any time, the rest once an administrator can sign in, so with the go-live (#1956):

1. **`fakturace.app@`, the app's account.** It already runs `SCRIPT__Drive__Invoice_Pdf`, so it can write
   and read the folder of issued invoices on the **shared drive**: check that it still does. The app asks it
   for spreadsheets only.
2. **The accountant's sheet**: make `fakturace.app@` its **Editor**. The accountant stays a **Viewer**, since
   whatever anybody writes into a year's tab is written over with the next change of that year.
3. **`fakturace@`, the mailbox** the invoices go from and come back to. It holds `SCRIPT__Mail__Send` and
   `SCRIPT__Mail__Bounces`, each deployed under it, and is never the app's account.
4. **Connect the account**: Nastavení › _Účty Fakturace_, _Připojit účet_, and choose `fakturace.app@` in
   Google.
5. **Look at the first write**: within an hour every year with a document has its tab. The first run writes each tab once more, over what the script left.
6. **Retire `SCRIPT__Sheets__Accounting_Export`** once the sheet is right: nothing calls it any more.

### The test release

The image already carries Fakturace, which answers 503 while a required value is missing. The first
release with all of them set is a **test release**, and its PR says so at the top. The secrets, the
address, the certificate, the nightly backup and the way back can be tried nowhere but in production,
and they have to be right before #1956 brings the invoices in. Nobody can use the app yet.
Once it is deployed:

1. `https://fakturace.vednemesicnik.cz` answers **404**, and `fly logs --app cz-vednemesicnik` has no
   `[fakturace]` line. A 503 means that something is missing, and the line names it.
2. Look at the machine's memory, now that seven apps run in it: the production image tried with 1 GB
   used 440 to 475 MB, with Fakturace and without it alike.
3. Run the nightly backup by hand, **Actions → "Nightly backup of Fakturace" → Run workflow**, or
   `gh workflow run backup-nightly.yml --ref dev`. The run is green and its log says
   `Uploaded db/fakturace-nightly-…`.
4. Restore that copy into a temporary file
   ([\_manual-database-restore.md](_manual-database-restore.md#trying-a-nightly-copy-of-fakturace)).
5. When it opens, switch `SCRIPT__Drive__Database_Backup` off: nothing calls it any more.

The sign-in, the group, the e-mails and the PDFs stay untried behind the gate. #1956 is the go-live.

## Image store

Pre-generated image variants are served as static files from `/data/images` on the
mounted volume (the same volume as the SQLite database). The root directory is set
via the `IMAGE_STORE_PATH` env in `docker/fly/Dockerfile` (`/data/images`). No Sharp runs on the
read path — the resource routes just stream the ready-made files. Image metadata
(`version`, dimensions, LQIP) lives in the DB; the images themselves are on the
volume — SQLite no longer holds image blobs.

The backend is selected by `STORE_DRIVER` — a non-secret toggle in `fly.toml`
`[env]` (`volume` by default, `tigris` for object storage — see below) that governs
every store (images and issue PDFs). Callers are unchanged: both drivers implement
the same `ObjectStore` interface.

### Object storage (Tigris)

Tigris (S3-compatible, integrated with Fly) removes the two volume limitations:
image durability no longer depends on a single machine's volume, and the DB backup
no longer needs to contain images. The resource routes still stream the files (the
app stays on the read path), but a cache hit at Cloudflare's edge keeps origin
traffic rare (URLs are content-versioned + `immutable`).

Set it up once:

1. Create the bucket. This provisions `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
   `AWS_REGION`, `AWS_ENDPOINT_URL_S3` and `BUCKET_NAME` as app secrets.
   ```shell
   fly storage create --app cz-vednemesicnik
   ```
   The bucket is shared: images live under the `images/` prefix and issue PDFs under
   `pdfs/` (each store's `keyPrefix`), in the same bucket.
2. Select the driver in `fly.toml` `[env]` so the config stays the single source of
   truth, then deploy:
   ```toml
   # fly.toml
   [env]
     STORE_DRIVER = 'tigris'
   ```
   ```shell
   fly deploy --app cz-vednemesicnik
   ```

   > **Why not `fly secrets set`?** A secret *would* take effect — on Fly, secrets
   > override same-named `[env]` values — but `STORE_DRIVER` is not sensitive,
   > and a secret would silently contradict the visible `[env]` line (it would still
   > read `'volume'` while the app runs on Tigris). Keep the toggle in `[env]` and
   > reserve secrets for real credentials (`AWS_*`, `BUCKET_NAME`, `SESSION_SECRET`, …).

When `STORE_DRIVER = 'tigris'`, `initEnv` requires all five S3 vars
(`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_ENDPOINT_URL_S3`,
`BUCKET_NAME`) and the app refuses to boot if any is missing — so a half-configured
bucket fails fast at startup rather than on the first image request. The check is
gated on the driver, not the environment (`tigris` can run locally against s3mock).

### Managing the Tigris bucket over `fly ssh`

The production image ships an `object-store` CLI for ad-hoc bucket operations — no
one-off scripts. It is a self-contained TypeScript file run via Node 26 native type
stripping, reusing the already-bundled `@aws-sdk/client-s3`; it reads the same
`AWS_*` / `BUCKET_NAME` secrets the app uses, so no extra setup is needed.

```shell
fly ssh console --app cz-vednemesicnik
```

```shell
object-store ls                     # list every object in the bucket
object-store ls images/             # list only the images namespace
object-store ls pdfs/               # list only the issue-PDF namespace
object-store stat images/ab/<id>/v1/960.avif   # metadata for one object
object-store put ./cover.avif images/ab/<id>/v1/960.avif   # upload a file
object-store get images/ab/<id>/v1/960.avif /tmp/960.avif  # download to a file that is not there yet
object-store rm images/ab/<id>/v1/960.avif      # delete one object
object-store rm images/ab/<id>/                 # delete a whole "directory" (recursive!)
object-store --help
```

> **Caution:** a key ending in `/` deletes **recursively** — `object-store rm images/`
> would wipe every image variant. Double-check the prefix before running `rm`.

### Issue PDFs in the store

Issue PDFs live in the `pdfs/` namespace of the object store, the same way images do —
uploads write only to the store and are served from it. The legacy `IssuePDF.blob`
SQLite column, a one-off backfill, and the loader's blob fallback existed only to move
the historical PDFs across; all three were removed once the migration was verified in
production (issue #108).

### Reclaiming space after the blob drop (one-off)

The migration that dropped the legacy in-DB `IssuePDF.blob` column frees a lot of space
inside the SQLite file, but SQLite does not return it to the filesystem until a
`VACUUM`. Run it **once** after that migration has been deployed:

1. SSH into the console.
```shell
fly ssh console --app cz-vednemesicnik
```
2. Compact the database, then exit with `Ctrl`+`D`.
```shell
sqlite3 /data/sqlite.db 'VACUUM;'
```

`VACUUM` cannot run inside the migration (SQLite forbids it in a transaction), which
is why it is a separate manual step.

### Volume sizing

Each image expands to up to 10 variant files (≤5 widths × avif + jpeg) plus an
optional OG crop — more files than the single blob it replaced, but the total is
still small (tens of MB for the current content). With the blobs gone from SQLite the
database is well below its previous size, so the combined footprint on the volume is
**down**. Monitor usage and extend the volume if the image store grows:

```shell
fly volume list --app cz-vednemesicnik
fly volume extend <volume-id> --size 3 --app cz-vednemesicnik
```
