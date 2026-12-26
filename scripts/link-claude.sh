#!/bin/sh

# Links each project skill into a .claude/skills next to it, where Claude Code discovers
# skills: the root's .agents/skills into .claude/skills, and each application's
# apps/<app>/.agents/skills into apps/<app>/.claude/skills. Claude Code loads an
# application's skills once it reads or edits a file in that folder, so the web's stack
# skills (React Router, Prisma) and Publikace's (Remix) stay out of the other's way.
#
# Links each rule that names its files too, from every .agents/rules into the root's
# .claude/rules: the shared ones by their name, an application's in a folder of its own
# (.claude/rules/web/comments). Claude Code reads a rule's `paths:` from the folder that holds
# .claude, so all of them sit at the root and Publikace's can name the other Remix apps. A rule
# without `paths:` is about a situation, not a file, and would load into every session: it is
# not linked. A session in a worktree reads the worktree's own links, not the main checkout's.
#
# The links are gitignored, and the root's postinstall runs this, so an install writes them.
#
# Publikace's `remix` skill is the scaffolder's, not tracked: it is copied from the
# installed @remix-run/cli's template (run `pnpm install` first) on every run.
#
# One link per skill and rule rather than one link for the whole directory, so personal skills can
# sit next to the project ones. Idempotent: a correct link is left alone, a link pointing
# elsewhere is replaced, a dangling link to a removed one is deleted, and a real file or
# directory is never clobbered (it is reported and skipped).
#
# Usage: sh ./scripts/link-claude.sh   (pnpm claude:link, from the root)

# Callers invoke this as `sh ./scripts/...`, which ignores shebang flags.
set -e

cd "$(dirname "$0")/.."

# Copies the skills `remix new` writes into an app from @remix-run/cli's template, which
# only resolves through the app's own `remix` dependency (pnpm does not hoist it).
copy_scaffold_skill() {
  APP="$1"
  NAME="$2"
  TEMPLATE=$(cd "$APP" && node -e '
    const { createRequire } = require("node:module")
    const { dirname, join } = require("node:path")
    try {
      const fromRemix = createRequire(require.resolve("remix/package.json"))
      console.log(join(dirname(fromRemix.resolve("@remix-run/cli/package.json")), "template"))
    } catch {}
  ')
  if [ -z "$TEMPLATE" ] || [ ! -d "$TEMPLATE/.agents/skills/$NAME" ]; then
    echo "Skipped $APP/.agents/skills/$NAME: @remix-run/cli is not installed, run pnpm install" >&2
    return
  fi
  rm -rf "$APP/.agents/skills/$NAME"
  mkdir -p "$APP/.agents/skills"
  cp -R "$TEMPLATE/.agents/skills/$NAME" "$APP/.agents/skills/$NAME"
}

# Removes the links in the folder $1 that lead into a folder $2 (/.agents/rules/) and are dangling.
remove_dangling() {
  for LINK in "$1"/*; do
    [ -L "$LINK" ] && [ ! -e "$LINK" ] || continue
    case "$(readlink "$LINK")" in
      *"$2"*) rm "$LINK" && echo "Removed dangling $LINK" ;;
    esac
  done
}

# Makes $1 a link to $2, never in place of a real file or directory.
write_link() {
  if [ -L "$1" ]; then
    [ "$(readlink "$1")" = "$2" ] && return
    rm "$1"
  elif [ -e "$1" ]; then
    echo "Skipped $1: it is a real file or directory, not a link. Remove it to use the project's." >&2
    return
  fi

  ln -s "$2" "$1"
  echo "Linked $1 -> $2"
}

link_skills() {
  BASE="$1"
  SOURCE="$BASE/.agents/skills"
  TARGET="$BASE/.claude/skills"

  # Nothing to link, e.g. in a Docker build context without .agents/.
  [ -d "$SOURCE" ] || return 0

  mkdir -p "$TARGET"
  remove_dangling "$TARGET" "/.agents/skills/"

  for SKILL in "$SOURCE"/*/; do
    [ -f "${SKILL}SKILL.md" ] || continue
    NAME=$(basename "$SKILL")
    write_link "$TARGET/$NAME" "../../.agents/skills/$NAME"
  done
}

# Whether the frontmatter of the rule file $1 has `paths:`.
names_its_files() {
  awk '/^---$/ { fences++; next } fences == 1 && /^paths:/ { found = 1 } fences > 1 { exit }
    END { exit !found }' "$1"
}

# Links the rules in $1 into the folder $2, from which the root is $3.
link_rules() {
  SOURCE="$1"
  TARGET="$2"
  TO_ROOT="$3"

  [ -d "$SOURCE" ] || return 0

  mkdir -p "$TARGET"

  for RULE in "$SOURCE"/*/; do
    [ -f "${RULE}RULE.md" ] || continue
    NAME=$(basename "$RULE")
    if names_its_files "${RULE}RULE.md"; then
      write_link "$TARGET/$NAME" "$TO_ROOT/$SOURCE/$NAME"
    elif [ -L "$TARGET/$NAME" ]; then
      rm "$TARGET/$NAME"
      echo "Removed $TARGET/$NAME: the rule names no paths"
    fi
  done
}

[ -f apps/publikace/package.json ] && copy_scaffold_skill apps/publikace remix

link_skills .
for APP in apps/*/; do
  link_skills "${APP%/}"
done

# Every folder of links, not only those that still have rules to link.
for TARGET in .claude/rules .claude/rules/*/; do
  remove_dangling "${TARGET%/}" "/.agents/rules/"
done

link_rules .agents/rules .claude/rules ../..
for APP in apps/*/; do
  APP="${APP%/}"
  link_rules "$APP/.agents/rules" ".claude/rules/$(basename "$APP")" ../../..
done
