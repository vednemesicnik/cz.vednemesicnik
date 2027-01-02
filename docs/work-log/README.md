# Work log

A dated log of what the work settled on, and why. One entry per thing worth knowing later:
an architecture or data-model shape, a policy, a security mechanism, a tool chosen over
another, or a proposal dropped for a reason that will come up again. The topic documents in
`docs/` describe how things are. An entry says how they got that way and what was turned
down.

**An entry is context, not a rule.** It records the best answer at the time it was written.
Nothing is ideal, and the app keeps changing, so any entry may be revisited. Read the entries
about an area before changing it, so that a change of direction is deliberate. Then change
direction when it is better, and log it.

UX, layout and visuals are worked out in the design project (`apps/web/docs/_design-project.md`), and
user-facing Czech by the copywriter (`apps/web/docs/_copy-context.md`). An entry names what the
design decided and the screen that draws it (`12a`), never a design question's code: the questions
are working files, retired once settled. It does not restate the drawing.

Agents write entries with the `/log-work` skill.

## Format

Start from [`_template.md`](_template.md). An entry is `NNNN-kebab-title.md`, numbered in
order and never renumbered. The title says what was settled, not the topic.

- **Date** is the day the work settled on it, not the day the file was written.
- **Later** names the entry that changed direction since. Adding it is the only edit an old
  entry needs. Its text stays as history; fixing a fact or a broken link is fine.

Code comments cite an entry by its number (`log 0022`).

## Index

| # | Entry | Date | Later |
| --- | --- | --- | --- |
| [0001](0001-keep-what-the-work-settles-in-the-repository.md) | Keep what the work settles in the repository | 2026-10-13 | [0038](0038-decisions-are-kept-as-a-work-log.md) |
| [0002](0002-nonce-csp-deferred.md) | Defer the nonce-based Content-Security-Policy | 2026-07-09 |  |
| [0003](0003-exactly-one-owner.md) | Exactly one Owner | 2026-07-10 |  |
| [0004](0004-separate-auth-log-and-audit-log.md) | Separate the auth log from the audit log | 2026-07-10 |  |
| [0005](0005-review-gate-keys-off-role-level.md) | The review gate keys off the role level | 2026-07-12 |  |
| [0006](0006-archive-issue-is-the-printed-magazine-only.md) | The archive `Issue` is the printed magazine only | 2026-07-14 |  |
| [0007](0007-translate-the-interface-not-the-content.md) | Translate the interface, not the content | 2026-07-19 |  |
| [0008](0008-public-forms-carry-their-own-notice.md) | Public forms carry their own data-protection notice | 2026-08-02 |  |
| [0009](0009-no-transparent-bank-account.md) | No transparent bank account | 2026-09-28 |  |
| [0010](0010-one-component-per-role.md) | One component per role, no administration twins | 2026-10-10 |  |
| [0011](0011-passkeys-have-no-name.md) | Passkeys have no name or note | 2026-10-11 |  |
| [0012](0012-live-events-carry-the-actor-name-to-every-session.md) | Live content events carry the actor's name to every administration session | 2026-10-13 |  |
| [0013](0013-content-is-submitted-only-the-coordinator-approves-and-publishes.md) | Every content type is submitted for review; only the Coordinator approves and publishes | 2026-09-28 |  |
| [0014](0014-activity-guidance-is-a-skill-not-a-rule.md) | Guidance for one body of work is a skill, not a rule | 2026-10-14 |  |
| [0015](0015-edits-check-the-stored-record-not-the-form.md) | Content edits check the stored record, never the form | 2026-10-14 |  |
| [0016](0016-records-are-added-and-edited-on-their-own-page.md) | Records are added and edited on their own page, not in a dialog | 2026-10-14 |  |
| [0017](0017-every-list-with-filters-has-saved-filters.md) | Every administration list with filters has saved filters, and Stav filters by queue | 2026-10-14 |  |
| [0018](0018-agents-decide-and-inform.md) | Agents make architecture, product and security calls and report them | 2026-10-15 |  |
| [0019](0019-the-edit-lock-lives-on-the-content-row.md) | The edit lock lives on the content row, and the article has it first | 2026-10-15 |  |
| [0020](0020-a-new-article-is-a-draft-created-on-click.md) | A new article is a draft created on click, not a page | 2026-10-15 | [0039](0039-a-public-address-is-unique-only-once-published.md) |
| [0021](0021-an-edit-hold-belongs-to-a-page-load-and-never-moves-updated-at.md) | An edit hold belongs to one page load, and a hold write never moves `updatedAt` | 2026-10-15 |  |
| [0022](0022-a-document-autosaves-its-whole-form-from-the-holding-tab.md) | A Document autosaves its whole form from the holding tab, one save at a time | 2026-10-15 | [0039](0039-a-public-address-is-unique-only-once-published.md) |
| [0023](0023-a-lost-edit-hold-turns-the-editor-read-only.md) | A lost edit hold turns the editor read-only, and the edit comes back only through a reload | 2026-10-15 |  |
| [0024](0024-dates-are-utc-instants-shown-in-prague-time-without-temporal.md) | Dates are UTC instants shown in Prague time, with `Date` and `Intl` until Temporal is Baseline | 2026-10-15 |  |
| [0025](0025-a-save-removes-a-link-only-when-the-editor-sends-it-as-removed.md) | A save removes a category or tag link only when the editor sends it as removed | 2026-10-15 |  |
| [0026](0026-the-association-is-the-owners-author-and-only-the-coordinator-adds-it.md) | The association is the Owner's author, and only the Coordinator adds it to an article | 2026-10-16 |  |
| [0027](0027-each-article-image-saves-on-its-own.md) | Each article image saves on its own | 2026-10-16 | [0076](0076-pageseo-is-gone-and-the-main-image-always-has-its-share-crop.md) |
| [0028](0028-the-main-image-stands-first-in-the-gallery.md) | The main image stands first in the gallery, in the editor as on the web | 2026-10-19 |  |
| [0029](0029-an-admin-upload-stays-on-fetch-and-can-be-cancelled-until-it-saves.md) | An admin upload stays on `fetch`, shows no progress, and can be cancelled until it saves | 2026-10-19 |  |
| [0030](0030-an-archive-issue-is-year-order-and-supplement-and-its-title-is-computed.md) | An archive issue is its year, order and supplement, and its title is computed, never stored | 2026-10-20 | [0039](0039-a-public-address-is-unique-only-once-published.md) |
| [0031](0031-an-archive-issue-is-published-without-choosing-a-date.md) | An archive issue is published without choosing a date | 2026-10-20 |  |
| [0032](0032-a-new-archive-issue-is-a-draft-with-the-next-free-number.md) | A new archive issue is a draft with the next free number, and its number saves as one | 2026-10-20 | [0034](0034-a-new-archive-issue-starts-without-a-number-and-the-editor-offers-the-next-free-one.md) |
| [0033](0033-an-issue-pdf-has-no-file-name-until-its-number-is-complete.md) | An issue's PDF has no file name until its year and order are both there | 2026-10-20 | [0039](0039-a-public-address-is-unique-only-once-published.md) |
| [0034](0034-a-new-archive-issue-starts-without-a-number-and-the-editor-offers-the-next-free-one.md) | A new archive issue starts without a number, and the editor offers the next free one | 2026-10-21 | [0039](0039-a-public-address-is-unique-only-once-published.md) |
| [0035](0035-every-administration-page-is-live.md) | Every administration page is live, and the article list's live row is the default on every list | 2026-10-22 | [0052](0052-every-content-list-reloads-only-the-rows-on-screen.md) |
| [0036](0036-a-delete-waits-for-every-open-editor.md) | A delete waits for every open editor, one's own included, and an editor whose content was deleted says so | 2026-10-22 |  |
| [0037](0037-apps-script-web-apps-are-split-by-privilege.md) | Apps Script web apps are split by privilege | 2026-10-22 |  |
| [0038](0038-decisions-are-kept-as-a-work-log.md) | Decisions are kept as a work log, not as binding records | 2026-10-23 |  |
| [0039](0039-a-public-address-is-unique-only-once-published.md) | A public address is unique only once it is published, and a Document keeps what was typed | 2026-10-23 | [0047](0047-an-episode-address-is-unique-within-its-podcast-once-published.md), [0076](0076-pageseo-is-gone-and-the-main-image-always-has-its-share-crop.md) |
| [0040](0040-a-missing-sign-in-record-means-never-only-inside-the-retention-window.md) | A missing sign-in record means "never" only inside the retention window | 2026-10-23 |  |
| [0041](0041-a-role-edit-writes-the-role-only-while-it-is-the-one-the-form-loaded.md) | A role edit writes the role only while it is the one the form loaded | 2026-10-23 |  |
| [0042](0042-an-account-event-is-a-bare-hint-and-a-session-reloads-on-its-own-account.md) | An account event is a bare hint, and every page reloads on its own account's event | 2026-10-24 |  |
| [0043](0043-content-history-holds-an-author-and-an-e-mail-change-is-recorded.md) | Content history holds an author like an approval, and an e-mail change is recorded without an address | 2026-10-25 |  |
| [0044](0044-a-list-row-folds-on-a-phone-through-the-admin-table-parts.md) | A list row folds on a phone through the admin-table parts, and the phone rows keep the 24 px page gutter | 2026-10-25 | [0045](0045-the-phone-page-gutter-is-16-px-from-one-token.md), [0046](0046-every-administration-list-folds-on-a-phone.md) |
| [0045](0045-the-phone-page-gutter-is-16-px-from-one-token.md) | The phone page gutter is 16 px, from one token | 2026-10-25 |  |
| [0046](0046-every-administration-list-folds-on-a-phone.md) | Every administration list folds on a phone; folding is no longer an option | 2026-10-26 |  |
| [0047](0047-an-episode-address-is-unique-within-its-podcast-once-published.md) | An episode's address is unique within its podcast once published, ahead of its editor | 2026-10-26 | [0048](0048-an-episode-is-a-draft-with-the-next-number-unique-only-once-published.md) |
| [0048](0048-an-episode-is-a-draft-with-the-next-number-unique-only-once-published.md) | An episode is a draft with the next number, unique only once published, and its links save as typed | 2026-10-27 |  |
| [0049](0049-a-podcast-is-a-draft-created-on-click-with-its-cover-saved-on-its-own.md) | A podcast is a draft created on click, its cover saves on its own, and an empty address stays empty | 2026-10-28 |  |
| [0050](0050-every-content-list-runs-its-bulk-actions-through-one-runner.md) | Every content list runs its bulk actions through one runner over the state handlers | 2026-10-29 |  |
| [0051](0051-the-dashboard-is-the-lists-rows-in-one-queue-and-only-the-coordinator-has-it.md) | The dashboard is the lists' rows in one queue, and only the Coordinator has a queue | 2026-10-29 |  |
| [0052](0052-every-content-list-reloads-only-the-rows-on-screen.md) | Every content list reloads only the rows on screen, so a live change never moves a row | 2026-10-29 |  |
| [0053](0053-the-first-image-of-an-empty-gallery-becomes-the-main-one.md) | The first image of an empty gallery becomes the main one, and of uploads side by side the first to commit | 2026-10-29 |  |
| [0054](0054-what-sticks-under-the-header-rides-its-shift-through-one-variable.md) | What sticks under the header rides its shift through one variable, in CSS alone | 2026-10-30 |  |
| [0055](0055-the-web-marks-its-preview-and-the-editor-gets-no-preview-frame.md) | The web marks its own preview, and the editor gets no preview frame | 2026-10-30 | [0056](0056-categories-and-tags-preview-as-content-and-archived-ones-never-open.md) |
| [0056](0056-categories-and-tags-preview-as-content-and-archived-ones-never-open.md) | Categories and tags preview as content of their own, and archived ones never open | 2026-10-30 |  |
| [0057](0057-a-membership-application-lives-in-its-cookie-until-the-script-stores-it.md) | A membership application lives in its cookie until the script stores it | 2026-11-01 | [0058](0058-the-client-address-is-believed-only-with-our-zones-secret.md), [0073](0073-the-membership-address-is-confirmed-by-a-code-made-again-from-the-cookie.md) |
| [0058](0058-the-client-address-is-believed-only-with-our-zones-secret.md) | The client's address from Cloudflare is believed only with our zone's secret | 2026-11-01 |  |
| [0059](0059-a-script-with-secrets-or-installable-triggers-is-not-bound-to-a-file-people-edit.md) | A script with secrets or installable triggers is not bound to a file people edit | 2026-11-02 | [0060](0060-editorial-board-applications-are-a-tab-and-one-standalone-project-writes-the-sheet.md) |
| [0060](0060-editorial-board-applications-are-a-tab-and-one-standalone-project-writes-the-sheet.md) | Editorial-board applications are a tab, one standalone project writes the sheet, and `Stav` is what the web shows | 2026-11-02 | [0070](0070-scheduled-jobs-stamp-each-job-when-it-finishes-and-resume-on-the-next-night.md), [0188](0188-enrolments-leave-the-web-and-the-sheet-for-zadosti.md) |
| [0061](0061-a-retry-of-an-apps-script-call-is-opt-in-and-names-its-key.md) | A retry of an Apps Script call is opt-in and names its key | 2026-11-02 |  |
| [0062](0062-the-sign-in-request-answers-before-it-looks-the-address-up.md) | The sign-in request answers before it looks the address up | 2026-11-02 |  |
| [0063](0063-window-env-is-written-into-the-document.md) | `window.ENV` is written into the document | 2026-11-02 |  |
| [0064](0064-a-repeated-write-to-the-editorial-board-sheet-gets-its-first-answer.md) | A repeated write to the editorial-board sheet gets its first answer | 2026-11-02 |  |
| [0065](0065-a-pending-enrolment-waits-in-verification-and-a-room-may-send-it-together.md) | A pending enrolment waits in `Verification`, and a whole room may send the form together | 2026-11-03 | [0163](0163-the-editorial-board-enrolment-is-linked-from-every-article-and-from-redakce.md), [0188](0188-enrolments-leave-the-web-and-the-sheet-for-zadosti.md) |
| [0066](0066-the-enrolment-form-waits-for-its-e-mail-and-a-button-confirms-it.md) | The enrolment form waits for its e-mail, and a button confirms it | 2026-11-03 | [0084](0084-a-remix-3-server-in-front-of-the-web-routes-each-host-to-its-application.md), [0163](0163-the-editorial-board-enrolment-is-linked-from-every-article-and-from-redakce.md), [0188](0188-enrolments-leave-the-web-and-the-sheet-for-zadosti.md) |
| [0067](0067-inter-is-served-from-our-own-origin.md) | Inter is served from our own origin | 2026-11-04 |  |
| [0068](0068-acceptance-refuses-a-different-name-and-a-refused-fill-down-goes-to-pending.md) | Acceptance refuses a different name, and a refused fill-down goes to pending | 2026-11-04 | [0188](0188-enrolments-leave-the-web-and-the-sheet-for-zadosti.md) |
| [0069](0069-a-design-question-goes-to-an-agent-as-a-brief-of-what-the-product-needs.md) | A design question goes to an agent, as a brief of what the product needs | 2026-11-04 |  |
| [0070](0070-scheduled-jobs-stamp-each-job-when-it-finishes-and-resume-on-the-next-night.md) | Scheduled jobs stamp each job when it finishes and resume on the next night | 2026-11-04 | [0188](0188-enrolments-leave-the-web-and-the-sheet-for-zadosti.md) |
| [0071](0071-under-the-publication-account-only-the-mailer-sends-and-only-one-script-reads.md) | Under the publication account, only the Mailer sends and only one script reads | 2026-11-05 |  |
| [0072](0072-re-confirmation-links-are-signed-by-the-script-and-the-ladder-keeps-its-rungs-in-script-properties.md) | Re-confirmation links are signed by the script and the ladder keeps its rungs in Script Properties | 2026-11-06 | [0191](0191-the-activity-question-is-answered-in-publikace-and-its-links-carry-a-rounds-id.md) |
| [0073](0073-the-membership-address-is-confirmed-by-a-code-made-again-from-the-cookie.md) | The membership address is confirmed by a code made again from the cookie | 2026-11-06 |  |
| [0074](0074-feeds-are-public-and-a-podcast-feed-is-found-by-its-id.md) | Feeds are public, and a podcast's feed is found by its id | 2026-11-08 |  |
| [0075](0075-webmcp-waits-for-an-agent-that-calls-it.md) | WebMCP waits for an agent that calls it, on the website and in the administration | 2026-11-09 |  |
| [0076](0076-pageseo-is-gone-and-the-main-image-always-has-its-share-crop.md) | PageSEO is gone, and the main image always has its share crop | 2026-11-09 |  |
| [0077](0077-an-issue-pdf-opens-in-the-browsers-own-viewer-and-its-cover-is-uploaded.md) | An issue PDF opens in the browser's own viewer, and its cover is uploaded | 2026-11-11 |  |
| [0078](0078-a-subtree-turns-dark-by-declaring-the-roles-again-and-back-closes-an-overlay-the-router-never-sees.md) | A subtree turns dark by declaring the roles again, and Back closes an overlay the router never sees | 2026-11-11 |  |
| [0079](0079-a-long-page-has-no-floating-button-to-its-top-or-bottom.md) | A long page has no floating button to its top or bottom | 2026-11-12 |  |
| [0080](0080-pages-cross-fade-through-reacts-view-transition-keyed-by-their-address.md) | Pages cross-fade through React's ViewTransition, keyed by their address, and a list's image flies only on the click that chose it | 2026-11-12 |  |
| [0081](0081-the-link-up-returns-the-list-as-it-was-left-through-a-per-tab-trail.md) | The link up returns the list as it was left, through a per-tab trail keyed by history entry | 2026-11-12 | [0082](0082-a-web-list-page-past-the-last-redirects-to-the-last-page.md) |
| [0082](0082-a-web-list-page-past-the-last-redirects-to-the-last-page.md) | A web list page past the last redirects to the last page | 2026-11-12 |  |
| [0084](0084-a-remix-3-server-in-front-of-the-web-routes-each-host-to-its-application.md) | A Remix 3 server in front of the web routes each host to its application | 2026-11-22 | [0085](0085-requests-carry-the-protocol-of-base-url-and-the-action-origin-allowlist-is-gone.md) |
| [0085](0085-requests-carry-the-protocol-of-base-url-and-the-action-origin-allowlist-is-gone.md) | Requests carry the protocol of BASE_URL, and the action origin allowlist is gone | 2026-11-22 |  |
| [0086](0086-the-web-lives-in-apps-web-and-the-repository-root-is-the-host.md) | The web lives in apps/web, and the repository root is the host | 2026-11-26 |  |
| [0087](0087-publikace-joins-as-apps-publikace-with-its-history-and-its-own-tools.md) | Publikace joins as apps/publikace, with its history and its own tools | 2026-11-26 | [0089](0089-every-app-gets-its-own-tags-and-releases-and-one-deploy-remains.md) |
| [0088](0088-one-agent-setup-serves-both-applications-and-reads-each-apps-guide.md) | One agent setup serves both applications and reads each app's guide | 2026-11-26 |  |
| [0089](0089-every-app-gets-its-own-tags-and-releases-and-one-deploy-remains.md) | Every app gets its own tags and Releases, and one deploy remains | 2026-11-27 | [0090](0090-semver-versions-are-milestones-and-unreleased-work-reaches-dev-behind-a-gate.md) |
| [0090](0090-semver-versions-are-milestones-and-unreleased-work-reaches-dev-behind-a-gate.md) | Semver versions are milestones, and unreleased work reaches dev behind a gate | 2026-11-27 | [0091](0091-priority-and-effort-are-the-organisations-issue-fields-for-every-app.md), [0096](0096-only-a-major-version-is-planned-as-a-milestone.md) |
| [0091](0091-priority-and-effort-are-the-organisations-issue-fields-for-every-app.md) | Priority and Effort are the organisation's issue fields, for every app | 2026-11-27 | [0096](0096-only-a-major-version-is-planned-as-a-milestone.md), [0098](0098-the-plan-and-implement-skills-move-the-boards-status-forward.md) |
| [0092](0092-the-host-serves-publikace-from-its-prefixed-variables-and-only-its-start-fails-alone.md) | The host serves Publikace from its prefixed variables, and only its start fails alone | 2026-11-27 | [0109](0109-the-host-starts-every-remix-app-through-one-start-environment-and-reporter.md), [0158](0158-the-host-ends-its-event-streams-when-it-stops-and-cuts-what-is-left-at-four-seconds.md) |
| [0093](0093-the-host-reports-publikaces-errors-to-the-webs-sentry-and-only-those-no-retry-mends.md) | The host reports Publikace's errors to the web's Sentry, and only those no retry mends | 2026-11-27 |  |
| [0094](0094-publikace-is-production-unless-node-env-names-development-or-test.md) | Publikace is production unless NODE_ENV names development or test | 2026-11-27 |  |
| [0095](0095-a-job-started-by-hand-is-a-request-its-claim-redeems-and-says-nothing-about-its-trigger.md) | A job started by hand is a request its claim redeems, and says nothing about its trigger | 2026-11-27 | [0192](0192-publikaces-digest-runs-in-the-app-and-every-run-of-such-a-job-is-measured.md), [0198](0198-publikace-sends-the-final-versions-itself-and-no-apps-script-job-calls-it-any-more.md) |
| [0096](0096-only-a-major-version-is-planned-as-a-milestone.md) | Only a major version is planned as a milestone | 2026-11-27 |  |
| [0097](0097-publikace-keys-every-row-by-a-cuid.md) | Publikace keys every row by a CUID | 2026-11-28 | [0165](0165-the-remix-apps-sqlite-conventions-live-in-the-server-kit-and-a-test-holds-every-schema-to-them.md) |
| [0098](0098-the-plan-and-implement-skills-move-the-boards-status-forward.md) | The plan and implement skills move the board's Status forward | 2026-11-29 |  |
| [0099](0099-publikaces-browser-floor-follows-baseline-and-binds-its-assets.md) | Publikace's browser floor follows Baseline and binds its assets | 2026-11-30 |  |
| [0100](0100-the-design-system-follows-the-systems-mode-through-light-dark-not-an-attribute.md) | The design system follows the system's mode through light-dark(), not an attribute | 2026-11-30 | [0128](0128-the-remix-apps-write-their-light-dark-tokens-from-the-design-systems-tokens-json.md) |
| [0101](0101-the-remix-apps-share-one-ui-package-loaded-from-source.md) | The Remix apps share one UI package, loaded from source | 2026-11-30 | [0115](0115-the-remix-apps-components-own-their-styles-and-ds-is-a-reference-copy.md), [0118](0118-everything-in-packages-ui-a-browser-can-load-sits-under-public.md), [0178](0178-every-remix-app-says-a-waiting-and-a-failed-page-change-through-the-parts-every-page-already-draws.md) |
| [0102](0102-ucty-starts-as-a-copy-of-publikaces-skeleton-behind-one-gate.md) | Účty starts as a copy of Publikace's skeleton, the whole app behind one gate | 2026-12-01 |  |
| [0103](0103-the-remix-apps-share-their-server-code-in-packages-server-kit.md) | The Remix apps share their server code in packages/server-kit | 2026-12-01 |  |
| [0104](0104-every-remix-app-keeps-its-sessions-as-rows-written-by-the-kits-storage.md) | Every Remix app keeps its sessions as rows of one table shape, written by the kit's storage | 2026-12-01 |  |
| [0105](0105-ucty-has-one-administrator-named-by-the-deployment-and-reconciled-at-every-start.md) | Účty has one administrator, named by the deployment and reconciled at every start | 2026-12-02 | [0175](0175-zadosti-decides-each-kind-of-request-by-its-google-group-and-one-function-says-who-sees-which-queue.md) |
| [0106](0106-uctys-code-step-lives-in-a-cookie-bound-to-its-unverified-request.md) | Účty's code step lives in a cookie bound to its unverified request | 2026-12-02 | [0113](0113-the-remix-apps-run-every-write-one-at-a-time-one-queue-per-database.md), [0156](0156-ucty-leads-nobody-back-and-from-only-names-the-app.md) |
| [0107](0107-a-design-or-copy-question-looks-first-at-how-the-other-apps-solve-it.md) | A design or copy question looks first at how the other apps solve it | 2026-12-03 |  |
| [0108](0108-ucty-neither-asks-for-nor-sends-the-created-address.md) | Účty neither asks for nor sends the created address | 2026-12-03 |  |
| [0109](0109-the-host-starts-every-remix-app-through-one-start-environment-and-reporter.md) | The host starts every Remix app through one start, environment and reporter | 2026-12-03 |  |
| [0110](0110-uctys-applicant-pages-survive-a-lost-answer.md) | Účty's applicant's pages survive a lost answer: a form key, an hour-long outcome, one shared wait | 2026-12-04 |  |
| [0111](0111-the-remix-apps-hand-written-design-system-classes-may-only-shrink.md) | The Remix apps' hand-written design-system classes are listed, and the list may only shrink | 2026-12-04 | [0119](0119-a-hand-written-design-system-class-is-a-lint-error-packages-ui-included.md) |
| [0112](0112-uctys-administration-sits-under-admin.md) | Účty's administration sits under `/admin`, and its session cookie goes nowhere else | 2026-12-04 | [0175](0175-zadosti-decides-each-kind-of-request-by-its-google-group-and-one-function-says-who-sees-which-queue.md) |
| [0113](0113-the-remix-apps-run-every-write-one-at-a-time-one-queue-per-database.md) | The Remix apps run every write one at a time, one queue per database | 2026-12-05 |  |
| [0114](0114-schuzky-starts-on-the-server-kit-with-an-empty-hand-written-list.md) | Schůzky starts on the server kit with an empty hand-written list, and the favicons are shared | 2026-12-06 | [0119](0119-a-hand-written-design-system-class-is-a-lint-error-packages-ui-included.md), [0217](0217-the-remix-apps-share-one-browser-entry-and-a-first-versions-gate-stands-outside-the-error-pages.md) |
| [0115](0115-the-remix-apps-components-own-their-styles-and-ds-is-a-reference-copy.md) | The Remix apps' components own their styles, and `ds/` is a reference copy | 2026-12-06 | [0245](0245-all-css-classes-share-one-cascade-layer-and-a-default-stands-in-a-layer-under-them.md) |
| [0116](0116-a-fields-notes-are-the-roots-data-and-its-id-a-key-the-page-owns.md) | A field's notes are its root's data, and its id is a key the page owns | 2026-12-07 | [0117](0117-a-fields-hint-stays-beside-its-error.md) |
| [0117](0117-a-fields-hint-stays-beside-its-error.md) | A field's hint stays beside its error, and the error comes first | 2026-12-07 |  |
| [0118](0118-everything-in-packages-ui-a-browser-can-load-sits-under-public.md) | Everything in `packages/ui` a browser can load sits under `public/` | 2026-12-08 |  |
| [0119](0119-a-hand-written-design-system-class-is-a-lint-error-packages-ui-included.md) | A hand-written design-system class is a lint error, `packages/ui` included | 2026-12-08 |  |
| [0120](0120-the-remix-apps-link-the-tokens-and-not-components-css.md) | The Remix apps link the tokens, not `components.css` | 2026-12-08 |  |
| [0121](0121-uctys-public-form-answers-a-bot-as-it-answers-a-person.md) | Účty's public form answers a bot as it answers a person, and does nothing | 2026-12-08 |  |
| [0122](0122-esc-presses-a-dialogs-own-way-out-and-the-backdrop-does-nothing.md) | Esc presses a dialog's own way out, and the backdrop does nothing | 2026-12-08 |  |
| [0123](0123-each-icon-the-remix-apps-draw-is-a-component-of-its-own.md) | Each icon the Remix apps draw is a component of its own | 2026-12-08 |  |
| [0124](0124-schuzkys-core-is-built-on-fakes-before-the-real-google-adapters.md) | Schůzky's core is built on fakes before the real Google adapters | 2026-12-09 | [0148](0148-schuzky-invites-only-groups-that-show-their-members-to-the-whole-domain.md) |
| [0125](0125-schuzky-asks-whether-someone-may-organise-lazily-and-keeps-the-answer-ten-minutes.md) | Schůzky asks whether someone may organise lazily, and keeps the answer ten minutes | 2026-12-09 | [0179](0179-a-kept-group-answer-is-asked-again-ahead-and-no-app-keeps-a-second-copy-of-it.md) |
| [0126](0126-schuzky-counts-its-mailer-limits-from-notices-written-with-the-meeting.md) | Schůzky counts its mailer limits from notices written with the meeting | 2026-12-09 | [0145](0145-schuzky-renders-its-e-mails-and-hands-them-straight-to-the-mail-service.md), [0147](0147-schuzkys-e-mails-are-keyed-by-their-notice-leave-eight-at-a-time-and-carry-no-calendar.md) |
| [0127](0127-schuzkys-vote-answers-every-date-and-hidden-votes-never-leave-the-domain-function.md) | Schůzky's vote answers every date, and hidden votes never leave the domain function | 2026-12-10 |  |
| [0128](0128-the-remix-apps-write-their-light-dark-tokens-from-the-design-systems-tokens-json.md) | The Remix apps write their light-dark() tokens from the design system's `tokens.json` | 2026-12-11 |  |
| [0129](0129-a-guests-meeting-cookie-holds-its-links-token-and-one-resolver-turns-every-token-into-an-invitee.md) | A guest's meeting cookie holds its link's token, and one resolver turns every token into an invitee | 2026-12-11 | 0131 |
| [0130](0130-schuzkys-open-link-keeps-its-key-in-plain-and-a-vote-through-it-counts-only-after-the-e-mail-is-opened.md) | Schůzky's open link keeps its key in plain, and a vote through it counts only after the e-mail is opened | 2026-12-11 |  |
| [0131](0131-schuzky-confirms-an-open-link-vote-beside-the-resolver-and-counts-its-limits-where-the-rows-are-written.md) | Schůzky confirms an open-link vote beside the resolver, never inside it, and counts its limits where the rows are written | 2026-12-11 |  |
| [0132](0132-schuzkys-overview-tags-a-meeting-by-its-stored-state-and-groups-it-by-the-tag.md) | Schůzky's overview tags a meeting by its stored state and groups it by the tag | 2026-12-11 | 0133 |
| [0133](0133-schuzky-reads-the-end-of-voting-from-the-deadline-and-moves-a-meeting-only-through-one-table.md) | Schůzky reads the end of voting from the deadline and moves a meeting only through one table | 2026-12-11 |  |
| [0134](0134-schuzky-confirms-a-date-by-creating-the-event-first-under-an-id-it-chose.md) | Schůzky confirms a date by creating the event first, under an id it chose | 2026-12-11 | 0138, 0139, 0141 |
| [0135](0135-schuzky-settles-an-unanswered-confirmation-before-it-edits-a-meeting-and-never-reuses-a-dates-id.md) | Schůzky settles an unanswered confirmation before it edits a meeting, and never reuses a date's id | 2026-12-12 |  |
| [0136](0136-schuzky-cancels-a-meeting-past-the-daily-e-mails-and-keeps-the-date-it-had.md) | Schůzky cancels a meeting past the daily e-mails, and keeps the date it had | 2026-12-12 |  |
| [0137](0137-schuzky-writes-that-it-deletes-an-event-before-it-does-and-lets-google-tell-of-a-confirmed-meetings-end.md) | Schůzky writes that it deletes an event before it does, and lets Google tell of a confirmed meeting's end | 2026-12-12 | 0254 |
| [0138](0138-schuzky-changes-a-confirmed-date-under-the-events-etag-and-takes-a-proposed-date-for-the-chosen-one.md) | Schůzky changes a confirmed date under the event's etag, and takes a proposed date for the chosen one | 2026-12-12 | 0254 |
| [0139](0139-schuzky-owns-a-confirmed-meetings-texts-and-knows-its-own-change-by-an-id-on-the-event.md) | Schůzky owns a confirmed meeting's texts, and knows its own change by an id on the event | 2026-12-12 |  |
| [0140](0140-schuzky-reads-free-busy-by-whole-months-into-memory-and-only-for-a-viewer-signed-in-on-the-domain.md) | Schůzky reads free/busy by whole months into memory, and only for a viewer signed in on the domain | 2026-12-13 |  |
| [0141](0141-schuzkys-first-version-writes-no-event-into-an-organisers-own-calendar.md) | Schůzky's first version writes no event into an organiser's own calendar | 2026-12-13 |  |
| [0142](0142-schuzky-asks-ucty-only-for-a-proven-guest-while-drawing-the-page-and-keeps-no-answer.md) | Schůzky asks Účty only for a proven guest, while drawing the page, and keeps no answer | 2026-12-13 |  |
| [0143](0143-schuzky-runs-its-jobs-by-the-clock-in-its-process-and-makes-up-for-a-missed-time.md) | Schůzky runs its jobs by the clock in its process and makes up for a missed time | 2026-12-14 | [0192](0192-publikaces-digest-runs-in-the-app-and-every-run-of-such-a-job-is-measured.md), [0195](0195-the-comment-digest-runs-in-publikace-and-keeps-the-scripts-keys.md) |
| [0144](0144-schuzky-sends-an-unconfirmed-timed-e-mail-again-under-its-key-and-decides-by-the-day.md) | Schůzky sends an unconfirmed timed e-mail again under its key, and decides by the day | 2026-12-14 |  |
| [0145](0145-schuzky-renders-its-e-mails-and-hands-them-straight-to-the-mail-service.md) | Schůzky renders its e-mails and hands them straight to the mail service | 2026-12-14 |  |
| [0146](0146-schuzkys-night-jobs-read-the-calendar-before-they-close-and-delete-by-conditions-in-the-statement.md) | Schůzky's night jobs read the calendar before they close, and delete by conditions in the statement | 2026-12-14 | [0153](0153-schuzkys-retention-deletes-a-meetings-event-before-the-meeting-and-tells-nobody.md) |
| [0147](0147-schuzkys-e-mails-are-keyed-by-their-notice-leave-eight-at-a-time-and-carry-no-calendar.md) | Schůzky's e-mails are keyed by their notice, leave eight at a time and carry no calendar | 2026-12-14 | [0152](0152-everybody-on-the-domain-sees-schuzkys-guests-and-a-page-counts-its-time-from-its-request.md), [0166](0166-schuzkys-rows-move-to-cuids-and-an-e-mails-key-is-stored-with-its-notice.md) |
| [0148](0148-schuzky-invites-only-groups-that-show-their-members-to-the-whole-domain.md) | Schůzky invites only groups that show their members to the whole domain | 2026-12-14 |  |
| [0149](0149-schuzky-asks-for-every-scope-at-once-and-its-scopes-do-not-guard-peoples-events.md) | Schůzky asks for every scope at once, and its scopes do not guard people's events | 2026-12-14 | 0151 |
| [0150](0150-schuzky-lists-the-domains-people-and-refuses-an-address-that-is-nobody.md) | Schůzky lists the domain's people and refuses an address that is nobody | 2026-12-14 |  |
| [0151](0151-schuzkys-events-stay-in-the-calendar-they-were-sent-to-and-a-404-is-asked-about-twice.md) | Schůzky's events stay in the calendar they were sent to, and a 404 is asked about twice | 2026-12-14 | [0152](0152-everybody-on-the-domain-sees-schuzkys-guests-and-a-page-counts-its-time-from-its-request.md) |
| [0152](0152-everybody-on-the-domain-sees-schuzkys-guests-and-a-page-counts-its-time-from-its-request.md) | Everybody on the domain sees Schůzky's guests, and a page counts its time from its request | 2026-12-15 | [0153](0153-schuzkys-retention-deletes-a-meetings-event-before-the-meeting-and-tells-nobody.md), [0253](0253-schuzkys-events-stand-in-the-own-calendar-of-its-mailbox-so-google-writes-from-it.md) |
| [0153](0153-schuzkys-retention-deletes-a-meetings-event-before-the-meeting-and-tells-nobody.md) | Schůzky's retention deletes a meeting's event before the meeting, and tells nobody | 2026-12-15 | [0155](0155-schuzkys-retention-keeps-a-past-meetings-event-without-its-guests-from-outside-the-domain.md) |
| [0154](0154-schuzky-counts-a-groups-member-of-type-other-as-a-person-and-a-calendar-without-meet-is-not-to-be-had.md) | Schůzky counts a group's member of type OTHER as a person, and a calendar without Meet is not to be had | 2026-12-15 |  |
| [0155](0155-schuzkys-retention-keeps-a-past-meetings-event-without-its-guests-from-outside-the-domain.md) | Schůzky's retention keeps a past meeting's event without its guests from outside the domain | 2026-12-15 |  |
| [0156](0156-ucty-leads-nobody-back-and-from-only-names-the-app.md) | Účty leads nobody back, and `from` only names the app | 2026-12-16 |  |
| [0157](0157-the-remix-apps-let-a-requests-work-finish-when-its-visitor-leaves.md) | The Remix apps let a request's work finish when its visitor leaves | 2026-12-16 |  |
| [0158](0158-the-host-ends-its-event-streams-when-it-stops-and-cuts-what-is-left-at-four-seconds.md) | The host ends its event streams when it stops, and cuts what is left at four seconds | 2026-12-17 |  |
| [0159](0159-portal-renders-members-markdown-through-an-allow-list-on-the-tree-and-its-history-keeps-no-text.md) | Portál renders members' Markdown through an allow-list on the tree, and its history keeps no text | 2026-12-17 | 0167 |
| [0160](0160-portal-marks-the-content-keepers-by-hand-and-keeps-group-answers-in-the-process.md) | Portál marks the section that keeps the content by hand, and keeps the group answers in the process | 2026-12-17 |  |
| [0161](0161-the-remix-apps-share-the-google-sign-ins-flow-and-keep-what-follows-it.md) | The Remix apps share the Google sign-in's flow, and keep what follows it | 2026-12-17 |  |
| [0162](0162-portals-link-changes-carry-what-they-were-made-on-and-a-removal-is-undone-from-its-toast.md) | Portál's link changes carry what they were made on, and a removal is undone from its toast | 2026-12-17 |  |
| [0163](0163-the-editorial-board-enrolment-is-linked-from-every-article-and-from-redakce.md) | The editorial-board enrolment is linked from every article and from *Redakce* | 2026-12-17 | [0188](0188-enrolments-leave-the-web-and-the-sheet-for-zadosti.md), [0252](0252-an-article-ends-with-two-equal-ways-on-joining-the-newsroom-and-supporting-the-magazine.md) |
| [0164](0164-portals-guide-form-works-without-script-and-a-refused-save-hands-back-the-text.md) | Portál's guide form works without script, and a refused save hands back the text | 2026-12-17 | 0167 |
| [0165](0165-the-remix-apps-sqlite-conventions-live-in-the-server-kit-and-a-test-holds-every-schema-to-them.md) | The Remix apps' SQLite conventions live in the server kit, and a test holds every schema to them | 2026-12-17 |  |
| [0166](0166-schuzkys-rows-move-to-cuids-and-an-e-mails-key-is-stored-with-its-notice.md) | Schůzky's rows move to CUIDs, and an e-mail's key is stored with its notice | 2026-12-17 |  |
| [0167](0167-the-guides-leave-portal-for-an-app-of-their-own-and-wait-in-apps-dokumenty.md) | The guides leave Portál for an app of their own, and wait in `apps/dokumenty` | 2026-12-18 |  |
| [0168](0168-portals-sources-are-configured-by-address-and-secret-and-their-last-answer-is-both-cache-and-unavailable-card.md) | Portál's sources are configured by address and secret, and their last answer is both the cache and the unavailable card | 2026-12-18 |  |
| [0169](0169-publikace-answers-portal-by-its-own-editor-rule-and-an-unsure-answer-is-an-empty-list.md) | Publikace answers Portál by its own editor-in-chief rule, and an answer it is unsure of is an empty list | 2026-12-18 | [0170](0170-portal-asks-publikace-at-its-public-address-as-schuzky-asks-ucty-and-the-cloudflare-premise-was-wrong.md), [0172](0172-publikace-answers-portal-a-card-per-role-and-a-source-kind-may-name-its-own-first-line.md) |
| [0170](0170-portal-asks-publikace-at-its-public-address-as-schuzky-asks-ucty-and-the-cloudflare-premise-was-wrong.md) | Portál asks Publikace at its public address, as Schůzky asks Účty; the Cloudflare premise was wrong | 2026-12-18 |  |
| [0171](0171-the-remix-apps-sign-in-silently-through-google-and-an-expiry-or-a-sign-out-still-shows-the-screen.md) | The Remix apps sign in silently through Google, and an expiry or a sign-out still shows the screen | 2026-12-19 |  |
| [0172](0172-publikace-answers-portal-a-card-per-role-and-a-source-kind-may-name-its-own-first-line.md) | Publikace answers Portál a card per role, and a source's kind may name its own first line | 2026-12-19 |  |
| [0173](0173-the-web-becomes-one-remix-app-administration-first-on-its-own-prisma-client.md) | The web becomes one Remix app, the administration first, both halves on its one Prisma client, and turns to semver with it | 2026-12-20 |  |
| [0174](0174-ucty-becomes-zadosti-without-a-redirect-and-starts-again-at-zadosti-v1-0-0.md) | Účty becomes Žádosti with no redirect from its old host, and its versions start again at `zadosti-v1.0.0` | 2026-12-20 |  |
| [0175](0175-zadosti-decides-each-kind-of-request-by-its-google-group-and-one-function-says-who-sees-which-queue.md) | Žádosti decides each kind of request by its Google group, and one function says who sees which queue | 2026-12-20 |  |
| [0176](0176-the-remix-apps-type-their-rows-from-a-generated-schema-and-generate-what-a-migration-repeats.md) | The Remix apps type their rows from a schema generated out of their migrations, generate what a migration repeats, and the finished web leaves Prisma | 2026-12-20 |  |
| [0177](0177-one-wrapper-around-each-remix-apps-router-draws-the-error-page-and-the-routes-keep-bare-answers.md) | One wrapper around each Remix app's router draws the error page, and the routes keep their bare answers | 2026-12-21 | [0178](0178-every-remix-app-says-a-waiting-and-a-failed-page-change-through-the-parts-every-page-already-draws.md) |
| [0178](0178-every-remix-app-says-a-waiting-and-a-failed-page-change-through-the-parts-every-page-already-draws.md) | Every Remix app says a waiting and a failed page change, through the parts every page already draws | 2026-12-21 |  |
| [0179](0179-a-kept-group-answer-is-asked-again-ahead-and-no-app-keeps-a-second-copy-of-it.md) | A kept group answer is asked again ahead of its end, and no app keeps a second copy of it | 2026-12-21 |  |
| [0180](0180-deciding-a-donation-request-deletes-it-and-the-uploaded-backups-never-hold-one.md) | Deciding a donation request deletes it, and the uploaded backups never hold one | 2026-12-21 |  |
| [0181](0181-the-newsroom-roster-lives-in-publikace-and-its-import-only-adds.md) | The newsroom roster lives in Publikace, and its import only adds | 2026-12-21 | [0189](0189-the-newsrooms-roles-are-kept-in-publikace-and-the-sheets-import-is-gone.md), [0194](0194-an-e-mail-address-on-the-roster-belongs-to-one-person.md) |
| [0182](0182-every-app-draws-in-one-canvas-format-named-vdm-app-and-one-cutter-reads-them-all.md) | Every app draws in one canvas format, named VDM_…_APP, and one cutter reads them all | 2026-12-22 |  |
| [0183](0183-the-webs-authors-follow-the-roster-by-its-id-and-meet-it-by-name-once.md) | The web's authors follow the roster by its ID, and meet it by name once | 2026-12-22 |  |
| [0184](0184-a-proposal-for-the-roster-is-worked-out-and-only-its-dismissal-is-kept.md) | A proposal for the roster is worked out, and only its dismissal is kept | 2026-12-22 | [0186](0186-a-contribution-proposes-its-sender-when-it-came-after-the-rosters-last-word-about-them.md), [0189](0189-the-newsrooms-roles-are-kept-in-publikace-and-the-sheets-import-is-gone.md), [0194](0194-an-e-mail-address-on-the-roster-belongs-to-one-person.md) |
| [0185](0185-a-query-of-the-web-waits-for-an-open-transaction-in-the-adapter-until-prisma-does-it.md) | A query of the web waits for an open transaction, in the adapter, until Prisma does it | 2026-12-22 |  |
| [0186](0186-a-contribution-proposes-its-sender-when-it-came-after-the-rosters-last-word-about-them.md) | A contribution proposes its sender when it came after the roster's last word about them | 2026-12-22 | [0194](0194-an-e-mail-address-on-the-roster-belongs-to-one-person.md) |
| [0187](0187-an-acceptance-is-written-to-the-roster-first-and-an-unconfirmed-one-waits-for-a-person.md) | An acceptance is written to the roster first, and an unconfirmed one waits for a person | 2026-12-22 |  |
| [0188](0188-enrolments-leave-the-web-and-the-sheet-for-zadosti.md) | Enrolments leave the web and the sheet for Žádosti | 2026-12-22 |  |
| [0189](0189-the-newsrooms-roles-are-kept-in-publikace-and-the-sheets-import-is-gone.md) | The newsroom's roles are kept in Publikace, and the sheet's import is gone | 2026-12-22 |  |
| [0190](0190-the-browser-remembers-what-opened-a-dialog-and-gives-it-the-focus-back.md) | The browser remembers what opened a dialog and gives it the focus back | 2026-12-23 |  |
| [0191](0191-the-activity-question-is-answered-in-publikace-and-its-links-carry-a-rounds-id.md) | The activity question is answered in Publikace, and its links carry a round's ID | 2026-12-23 |  |
| [0192](0192-publikaces-digest-runs-in-the-app-and-every-run-of-such-a-job-is-measured.md) | Publikace's digest runs in the app, and every run of such a job is measured | 2026-12-23 |  |
| [0193](0193-the-activity-questions-ladder-is-worked-out-each-day-and-drops-nobody-without-a-warning.md) | The activity question's ladder is worked out each day, and drops nobody without a warning | 2026-12-23 |  |
| [0194](0194-an-e-mail-address-on-the-roster-belongs-to-one-person.md) | An e-mail address on the roster belongs to one person | 2026-12-23 |  |
| [0195](0195-the-comment-digest-runs-in-publikace-and-keeps-the-scripts-keys.md) | The comment digest runs in Publikace and keeps the script's keys | 2026-12-23 | [0206](0206-the-suggestions-of-a-doc-are-read-as-a-list-without-its-text.md) |
| [0196](0196-the-print-folder-is-filled-in-publikace-every-hour-and-drive-makes-the-copies.md) | The print folder is filled in Publikace every hour, and Drive makes the copies | 2026-12-23 | [0204](0204-a-copy-waits-when-its-doc-cannot-be-compared-not-the-doc.md) |
| [0197](0197-the-app-asks-the-mailbox-about-replies-itself-and-files-a-consent-under-a-key-of-its-own.md) | The app asks the mailbox about replies itself, and files a consent under a key of its own | 2026-12-23 |  |
| [0198](0198-publikace-sends-the-final-versions-itself-and-no-apps-script-job-calls-it-any-more.md) | Publikace sends the final versions itself, and no Apps Script job calls it any more | 2026-12-23 |  |
| [0199](0199-the-editors-see-the-activity-question-as-it-stands-and-enter-the-answers-given-elsewhere.md) | The editors see the activity question as it stands, and enter the answers given elsewhere | 2026-12-23 |  |
| [0200](0200-a-final-version-is-not-marked-while-its-doc-has-an-open-suggestion.md) | A final version is not marked while its Doc has an open suggestion | 2026-12-24 |  |
| [0201](0201-a-remix-app-refuses-a-newer-database-and-a-rollback-reverts-the-migrations-first.md) | A Remix app refuses a newer database, and a rollback reverts the migrations first | 2026-12-24 |  |
| [0202](0202-an-approval-holds-until-the-docs-content-without-suggestions-changes.md) | An approval holds until the Doc's content without suggestions changes | 2026-12-24 | [0204](0204-a-copy-waits-when-its-doc-cannot-be-compared-not-the-doc.md), [0205](0205-an-edit-in-a-doc-that-cannot-be-compared-counts-from-googles-time-of-the-reading.md) |
| [0203](0203-a-replys-quote-is-folded-only-when-it-is-known-for-certain.md) | A reply's quote is folded only when it is known for certain | 2026-12-24 | [0207](0207-a-quote-without-marks-is-compared-with-the-e-mail-it-answers.md) |
| [0204](0204-a-copy-waits-when-its-doc-cannot-be-compared-not-the-doc.md) | When a Doc cannot be compared, its copy waits before print, not the Doc | 2026-12-24 |  |
| [0205](0205-an-edit-in-a-doc-that-cannot-be-compared-counts-from-googles-time-of-the-reading.md) | In a Doc that cannot be compared, an edit counts from the time Google gives to the reading before the PDF | 2026-12-24 |  |
| [0206](0206-the-suggestions-of-a-doc-are-read-as-a-list-without-its-text.md) | The suggestions of a Doc are read as a list, without its text | 2026-12-25 |  |
| [0207](0207-a-quote-without-marks-is-compared-with-the-e-mail-it-answers.md) | A quote without marks is compared with the e-mail it answers, and must be whole | 2026-12-25 |  |
| [0208](0208-a-signed-declaration-is-a-file-beside-the-database-and-a-draft-waits-on-the-server.md) | A signed declaration is a file beside the database, and a draft of an application waits on the server | 2026-12-25 |  |
| [0209](0209-an-admission-is-written-to-google-first-and-the-register-is-never-read-back.md) | An admission is written to Google first, and the register is never read back | 2026-12-25 | [0211](0211-the-members-are-in-a-sheet-of-their-own-that-people-write-into-too.md) |
| [0210](0210-zadosti-keeps-requests-only-and-the-members-stay-in-the-sheet.md) | Žádosti keeps requests only, and the members of the association stay in the sheet | 2026-12-25 | [0211](0211-the-members-are-in-a-sheet-of-their-own-that-people-write-into-too.md) |
| [0211](0211-the-members-are-in-a-sheet-of-their-own-that-people-write-into-too.md) | The members are in a sheet of their own, that people write into too | 2026-12-25 |  |
| [0212](0212-membership-applications-are-taken-in-zadosti-alone.md) | Applications for membership are taken in Žádosti alone | 2026-12-25 |  |
| [0213](0213-whoever-decides-a-kind-sends-the-link-to-its-form-from-the-queue.md) | Whoever decides a kind sends the link to its form from the queue | 2026-12-25 |  |
| [0214](0214-the-remix-apps-order-every-list-in-one-mode-by-buttons-and-by-a-pointers-drag.md) | The Remix apps order every list in one mode, by buttons and by a pointer's drag | 2026-12-26 |  |
| [0215](0215-the-agent-rules-stay-in-agents-and-claude-code-gets-links-to-them.md) | The agent rules stay in `.agents/rules/`, and Claude Code gets links to them | 2026-12-26 |  |
| [0216](0216-ukoly-names-a-person-by-an-id-and-stores-the-order-as-portal-does.md) | Úkoly names a person by an ID, and stores the order of its tasks as Portál does | 2026-12-26 |  |
| [0217](0217-the-remix-apps-share-one-browser-entry-and-a-first-versions-gate-stands-outside-the-error-pages.md) | The Remix apps share one browser entry, and a first version's gate stands outside the error pages | 2026-12-26 |  |
| [0218](0218-the-administrators-of-an-app-and-the-reading-of-its-forms-live-in-the-packages.md) | The administrators of an app and the reading of its forms live in the packages | 2026-12-26 | [0225](0225-the-sections-of-the-administrators-and-of-an-apps-accounts-live-in-the-packages.md) |
| [0219](0219-a-form-ukoly-refuses-gives-back-what-was-written.md) | A form Úkoly refuses gives back what was written | 2026-12-26 |  |
| [0220](0220-a-board-is-filtered-by-links-and-a-form-and-names-only-its-own-people.md) | A board is filtered by links and a form, and names only its own people | 2026-12-27 |  |
| [0221](0221-a-task-of-ukoly-moves-by-one-rule-its-page-and-its-store-share.md) | A task of Úkoly moves by one rule its page and its store share | 2026-12-27 | [0224](0224-a-card-dragged-on-a-board-sends-the-moves-of-its-buttons-and-stays-on-the-board.md) |
| [0222](0222-every-remix-app-has-one-settings-page-drawn-in-the-design-system.md) | Every Remix app has one Settings page, drawn in the design system | 2026-12-27 |  |
| [0223](0223-taking-a-solver-off-asks-the-membership-service-itself-and-one-member-stops-it.md) | Taking a solver off asks the membership service itself, and one member stops it | 2026-12-27 |  |
| [0224](0224-a-card-dragged-on-a-board-sends-the-moves-of-its-buttons-and-stays-on-the-board.md) | A card dragged on a board sends the moves of its buttons and stays on the board | 2026-12-27 |  |
| [0225](0225-the-sections-of-the-administrators-and-of-an-apps-accounts-live-in-the-packages.md) | The sections of the administrators and of an app's accounts live in the packages | 2026-12-27 | [0249](0249-schuzkys-people-are-those-who-signed-in-and-whom-a-meeting-invites-is-a-table-of-its-own.md) |
| [0226](0226-a-task-of-ukoly-is-deleted-like-any-other-change-and-leaves-a-line-without-its-content.md) | A task of Úkoly is deleted like any other change, and leaves a line without its content | 2026-12-27 |  |
| [0227](0227-settings-says-which-group-is-no-longer-known-and-waits-for-the-service-only-where-it-must.md) | Settings says which group is no longer known and waits for the service only where it must | 2026-12-27 | [0233](0233-any-google-group-of-the-domain-works-in-an-app-without-being-listed-first.md) |
| [0228](0228-the-manuals-are-open-to-anybody-and-kept-out-of-search-engines.md) | The manuals are open to anybody and kept out of search engines | 2026-12-27 |  |
| [0229](0229-fakturace-joins-the-repository-as-a-cleaned-working-tree-without-its-history.md) | Fakturace joins the repository as a cleaned working tree, without its history | 2026-12-28 |  |
| [0230](0230-fakturace-keeps-signatures-as-rows-reads-in-the-queue-and-knows-a-person-by-address.md) | Fakturace keeps signatures as rows, reads in the queue and knows a person by address | 2026-12-29 |  |
| [0231](0231-whoever-fills-in-the-artworks-form-is-the-provider.md) | Whoever fills in the artworks form is the provider | 2026-12-29 |  |
| [0232](0232-fakturaces-canvas-moved-with-its-bridge-and-its-token-record-and-left-real-details-behind.md) | Fakturace's canvas moved with its bridge and its token record, and left real details behind | 2026-12-29 |  |
| [0233](0233-any-google-group-of-the-domain-works-in-an-app-without-being-listed-first.md) | Any Google group of the domain works in an app without being listed first | 2026-12-29 |  |
| [0234](0234-the-state-stands-beside-a-records-title-and-the-toast-at-the-contents-start-edge.md) | The state stands beside a record's title, and the toast at the content's start edge | 2026-12-29 |  |
| [0235](0235-one-appearance-switch-for-all-the-remix-apps-and-no-signpost-in-settings.md) | One appearance switch for all the Remix apps, and no signpost in Settings | 2026-12-29 |  |
| [0236](0236-an-e-mail-fills-only-its-card-and-its-button-and-sets-their-text-colour-with-them.md) | An e-mail fills only its card and its button, and sets their text colour with them | 2026-12-29 |  |
| [0237](0237-fakturace-takes-over-the-old-invoices-as-sent-and-only-what-the-spreadsheet-knows.md) | Fakturace takes over the old invoices as sent, and only what the spreadsheet knows | 2026-12-29 |  |
| [0238](0238-fakturaces-release-gate-holds-its-background-work-too-and-an-unchecked-group-lets-nobody-in.md) | Fakturace's release gate holds its background work too, and an unchecked group lets nobody in | 2026-12-29 | 0243 |
| [0239](0239-a-standing-orders-run-files-every-missing-pdf-and-a-returned-e-mail-is-matched-by-address-too.md) | A standing orders run files every missing PDF, and a returned e-mail is matched by address too | 2026-12-29 |  |
| [0240](0240-the-host-backs-up-fakturace-every-night-and-a-database-that-is-gone-fails-the-run.md) | The host backs up Fakturace every night, and a database that is gone fails the run | 2026-12-29 |  |
| [0241](0241-what-an-action-needs-to-know-is-asked-in-a-dialog-not-under-a-split-button.md) | What an action needs to know is asked in a dialog, not under a split button | 2026-12-29 |  |
| [0242](0242-every-action-in-a-workflow-is-pinned-to-a-commit-githubs-own-too.md) | Every action in a workflow is pinned to a commit, GitHub's own too | 2026-12-29 |  |
| [0243](0243-fakturace-has-administrators-and-its-groups-in-the-database-as-the-other-apps.md) | Fakturace has administrators and its groups in the database, as the other apps | 2026-12-29 |  |
| [0244](0244-a-standing-order-signs-only-for-somebody-the-groups-still-name-and-waits-a-day-for-the-answer.md) | A standing order signs only for somebody the groups still name, and waits a day for the answer | 2026-12-29 |  |
| [0245](0245-all-css-classes-share-one-cascade-layer-and-a-default-stands-in-a-layer-under-them.md) | All `css()` classes share one cascade layer, and a default stands in a layer under them | 2026-12-29 |  |
| [0246](0246-every-apps-settings-keep-one-record-of-changes-and-a-person-goes-by-the-name-they-have-now.md) | Every app's Settings keep one record of changes, and a person goes by the name they have now | 2026-12-30 |  |
| [0247](0247-fakturace-writes-the-accountants-sheet-as-its-own-account-and-starts-without-it.md) | Fakturace writes the accountant's sheet as its own account, and starts without it | 2026-12-30 |  |
| [0248](0248-a-question-in-fakturace-has-an-address-of-its-own-and-its-forms-guard-themselves-over-the-shared-entry.md) | A question in Fakturace has an address of its own, and its forms guard themselves over the shared entry | 2026-12-30 |  |
| [0249](0249-schuzkys-people-are-those-who-signed-in-and-whom-a-meeting-invites-is-a-table-of-its-own.md) | Schůzky's people are those who signed in, and whom a meeting invites is a table of its own | 2026-12-30 |  |
| [0250](0250-the-link-up-in-the-remix-apps-is-a-step-back-when-the-page-above-is-the-one-before.md) | The link up in the Remix apps is a step back when the page above is the one before | 2026-12-30 |  |
| [0251](0251-one-question-of-a-few-fixed-answers-is-a-state-filter-and-every-other-filter-is-a-menu.md) | One question of a few fixed answers is a state filter, and every other filter is a menu | 2026-12-31 |  |
| [0252](0252-an-article-ends-with-two-equal-ways-on-joining-the-newsroom-and-supporting-the-magazine.md) | An article ends with two equal ways on, joining the newsroom and supporting the magazine | 2027-01-01 |  |
| [0253](0253-schuzkys-events-stand-in-the-own-calendar-of-its-mailbox-so-google-writes-from-it.md) | Schůzky's events stand in the own calendar of its mailbox, so Google writes from it | 2027-01-02 |  |
| [0254](0254-schuzky-writes-to-guests-outside-the-domain-about-a-confirmed-meeting-from-what-each-heard-last.md) | Schůzky writes to guests outside the domain about a confirmed meeting, from what each heard last | 2027-01-02 |  |
