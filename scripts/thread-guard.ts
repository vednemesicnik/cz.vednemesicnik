import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Claude Code hook (`.claude/settings.json`): while somebody in the shared room waits on this
 * session, the session does nothing but take its turn. It follows the threads the session opened
 * or answers in, and reads their state from the room's folder before every tool call and before a
 * turn ends. It keeps a promise of `/ask-copy`; it is no security boundary.
 */

const SELF = 'claude-code'
const ROOM_TOOL = 'mcp__vdm-dev-exchange__'

/** How long the other side may be silent before the user is asked whether to go on waiting. */
export const SILENCE_LIMIT = 30 * 60 * 1000

export type Thread = {
  code: string
  isClosed: boolean
  /** The last sign of the other side or the last turn, in epoch milliseconds. */
  lastContactAt: number
  lastAuthor: string
  /** Somebody else has joined the thread or written in it. */
  isAttended: boolean
}

/**
 * Whose move it is. `answer`: the other side waits for this one. `wait`: they are writing.
 * `silent`: nobody answered within the limit and the user has not been asked yet. `unattended`:
 * nobody is there to keep waiting. `closed`: it is settled.
 */
export type Standing = 'answer' | 'closed' | 'silent' | 'unattended' | 'wait'

export type HookInput = {
  agent_id?: string
  cwd?: string
  hook_event_name?: string
  session_id?: string
  tool_input?: Record<string, unknown>
  tool_name?: string
  tool_response?: unknown
}

export function standingOf(
  thread: Thread,
  now: number,
  askedAt: number | null,
): Standing {
  if (thread.isClosed) return 'closed'
  if (thread.lastAuthor !== SELF) return 'answer'
  if (!thread.isAttended) return 'unattended'
  const silentSince = thread.lastContactAt + SILENCE_LIMIT
  if (now < silentSince) return 'wait'
  return askedAt !== null && askedAt >= silentSince ? 'unattended' : 'silent'
}

const READING_COMMANDS = new Set(
  'cat cd cut echo grep head jq ls nl pwd rg sort stat tail test tr uniq wc'.split(
    ' ',
  ),
)
const READING_SUBCOMMANDS: Record<string, RegExp> = {
  find: /^(?!.*\s-(delete|exec|execdir|ok|okdir|fprint\w*)\b)/,
  gh: /^gh (issue|pr) (list|view|diff|checks)\b/,
  git: /^git (blame|diff|grep|log|ls-files|show|status)\b/,
  sed: /^sed (-E )?-n(?!.*\s(-i|--in-place))/,
}

/** Whether a shell command only reads, judged by its words; in doubt it does not. */
export function isReadingCommand(command: string): boolean {
  if (/\$\(|`|<\(/.test(command)) return false
  const bare = command
    .replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, 'TEXT')
    .replace(/\d?>\s*\/dev\/null|\d>&\d/g, '')
  if (bare.includes('>')) return false
  return bare
    .split(/&&|\|\||[;|&\n]/)
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .every((part) => {
      const name = part.split(/\s/, 1)[0] ?? ''
      return (
        READING_COMMANDS.has(name) ||
        (READING_SUBCOMMANDS[name]?.test(part) ?? false)
      )
    })
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/** The room itself, a question to the user and the task list never keep anybody waiting. */
function isTakingPart(tool: string, input: Record<string, unknown>): boolean {
  if (tool.startsWith(ROOM_TOOL)) return tool !== `${ROOM_TOOL}ask_open`
  if (tool === 'Skill') return /^ask-(copy|design)$/.test(text(input.skill))
  return [
    'AskUserQuestion',
    'ToolSearch',
    'mcp__ccd_turn__update_plan',
  ].includes(tool)
}

/** What an answer is checked and drafted with. */
function isPreparingAnswer(
  tool: string,
  input: Record<string, unknown>,
): boolean {
  if (tool === 'Bash') return isReadingCommand(text(input.command))
  if (tool === 'Write' || tool === 'Edit')
    return /\/tmp\/copy\//.test(text(input.file_path))
  return (
    ['Glob', 'Grep', 'LSP', 'Read'].includes(tool) ||
    /^mcp__claude-artifacts__(get|list|read)_/.test(tool)
  )
}

function isPullRequest(tool: string, input: Record<string, unknown>): boolean {
  return (
    (tool === 'Bash' && /\bgh pr (create|merge)\b/.test(text(input.command))) ||
    (tool === 'Skill' && text(input.skill).endsWith('commit-push-pr'))
  )
}

const MOVES: Record<'answer' | 'silent' | 'wait', (code: string) => string> = {
  answer: (code) =>
    `Thread ${code}: the other side has answered and waits for you. Read it (ask_read), check it, then ask_reply or ask_close. Nothing else until then.`,
  silent: (code) =>
    `Thread ${code}: no answer for 30 minutes. Ask the user with AskUserQuestion whether to keep waiting or close the thread.`,
  wait: (code) =>
    `Thread ${code}: the other side is writing. The next call is ask_wait on it, and nothing else until they answer.`,
}

/** Why the call, or the end of the turn when `tool` is `null`, has to wait; `null` lets it go. */
export function refusal(
  tool: string | null,
  input: Record<string, unknown>,
  standings: readonly { code: string; standing: Standing }[],
): string | null {
  const held = standings.flatMap(({ code, standing }) =>
    standing === 'answer' || standing === 'silent' || standing === 'wait'
      ? [{ code, standing }]
      : [],
  )
  /* An answer that lies there goes before waiting for another thread's. */
  const first = held.find(({ standing }) => standing === 'answer') ?? held[0]
  if (first !== undefined) {
    const isAllowed =
      tool !== null &&
      (isTakingPart(tool, input) ||
        (first.standing === 'answer' && isPreparingAnswer(tool, input)))
    if (!isAllowed) return MOVES[first.standing](first.code)
  }
  const open = standings.find(({ standing }) => standing !== 'closed')
  if (open !== undefined && tool !== null && isPullRequest(tool, input)) {
    return `Thread ${open.code} is still open: close it (ask_close) before the pull request.`
  }
  return null
}

/** Reads a thread's folder: `NN-<author>.md` turns, `arrival-<author>.md`, `thread.md`. */
export function readThread(folder: string): Thread {
  const head = readFileSync(join(folder, 'thread.md'), 'utf8')
  const files = readdirSync(folder)
  const turns = files.filter((file) => /^\d+-.+\.md$/.test(file)).sort()
  const authorOf = (file: string) => file.replace(/^(\d+|arrival)-|\.md$/g, '')
  const others = files.filter(
    (file) => /^(\d+|arrival)-.+\.md$/.test(file) && authorOf(file) !== SELF,
  )
  const contacts = [
    ...turns.slice(-1),
    ...others.filter((file) => file.startsWith('arrival-')),
  ]
  return {
    code: /^code: (.+)$/m.exec(head)?.[1]?.trim() ?? '',
    isAttended: others.length > 0,
    isClosed: /^closed: \d/m.test(head),
    lastAuthor: authorOf(turns.at(-1) ?? SELF),
    lastContactAt: Math.max(
      0,
      ...contacts.map((file) => statSync(join(folder, file)).mtimeMs),
    ),
  }
}

/** The folder of thread `id`, its code or its folder's name, in the room beside the checkout. */
export function findThread(from: string, id: string): string | null {
  let parent = from
  while (!existsSync(join(parent, 'dev-exchange-room', '.ask'))) {
    if (dirname(parent) === parent) return null
    parent = dirname(parent)
  }
  const room = join(parent, 'dev-exchange-room', '.ask')
  for (const kind of readdirSync(room)) {
    if (!statSync(join(room, kind)).isDirectory()) continue
    for (const name of readdirSync(join(room, kind)).sort().reverse()) {
      const head = join(room, kind, name, 'thread.md')
      if (!existsSync(head)) continue
      if (
        name === id ||
        readFileSync(head, 'utf8').includes(`\ncode: ${id}\n`)
      ) {
        return join(room, kind, name)
      }
    }
  }
  return null
}

type Watch = { askedAt: number | null; folders: string[] }

/** The hook's answer as Claude Code reads it from the standard output; `null` says nothing. */
export function answer(
  input: HookInput,
  root: string,
  now: number,
): object | null {
  /* A subagent started earlier goes on: nobody waits on it. */
  if (input.agent_id !== undefined) return null
  const session = (input.session_id ?? '').replace(/[^\w-]/g, '')
  if (session === '') return null
  const file = join(root, 'tmp', 'thread-guard', `${session}.json`)
  const watch: Watch = existsSync(file)
    ? (JSON.parse(readFileSync(file, 'utf8')) as Watch)
    : { askedAt: null, folders: [] }
  const tool = input.tool_name ?? ''
  const toolInput = input.tool_input ?? {}

  if (input.hook_event_name === 'PostToolUse') {
    if (tool === 'AskUserQuestion') {
      if (watch.folders.length === 0) return null
      watch.askedAt = now
    } else if (/ask_(open|reply|wait)$/.test(tool)) {
      const opened = /\] ([a-z0-9]+) \(/.exec(
        JSON.stringify(input.tool_response ?? ''),
      )?.[1]
      const id = text(toolInput.id) || opened
      const folder = id === undefined ? null : findThread(root, id)
      if (folder === null) {
        return {
          systemMessage: `thread-guard: thread ${id ?? '?'} is not in the room's folder.`,
        }
      }
      if (watch.folders.includes(folder)) return null
      watch.folders.push(folder)
    } else return null
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(watch))
    return null
  }

  const standings = watch.folders
    .filter((folder) => existsSync(join(folder, 'thread.md')))
    .map(readThread)
    .map((thread) => ({
      code: thread.code,
      standing: standingOf(thread, now, watch.askedAt),
    }))
  if (input.hook_event_name === 'Stop') {
    const reason = refusal(null, {}, standings)
    return reason === null ? null : { decision: 'block', reason }
  }
  const reason = refusal(tool, toolInput, standings)
  if (reason === null) return null
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const input = JSON.parse(readFileSync(0, 'utf8')) as HookInput
  const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd()
  const output = answer(input, root, Date.now())
  if (output !== null) process.stdout.write(JSON.stringify(output))
}
