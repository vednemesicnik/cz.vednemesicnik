import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { answer, isReadingCommand, SILENCE_LIMIT } from './thread-guard.ts'

const NOW = Date.parse('2026-12-14T09:20:00Z')
const MINUTE = 60_000
const ROOM = 'mcp__vdm-dev-exchange__'

let base: string
let root: string
let folder: string

/** Writes a file of the thread as if `minutesAgo` before `NOW`. */
function put(name: string, minutesAgo = 0, content = 'text') {
  const path = join(folder, name)
  writeFileSync(path, content)
  const at = new Date(NOW - minutesAgo * MINUTE)
  utimesSync(path, at, at)
}

function head(closed = '') {
  put('thread.md', 0, `---\nid: x\ncode: abcd1234\nkind: copy\n${closed}---\n`)
}

function pre(
  tool_name: string,
  tool_input: Record<string, unknown> = {},
  now = NOW,
) {
  const input = {
    hook_event_name: 'PreToolUse',
    session_id: 's1',
    tool_input,
    tool_name,
  }
  return JSON.stringify(answer(input, root, now) ?? 'allowed')
}

function post(
  tool_name: string,
  tool_input: Record<string, unknown>,
  now = NOW,
) {
  const tool_response = [
    { text: '[theirs] abcd1234 (copy, 1 turns)\n  Topic', type: 'text' },
  ]
  const input = {
    hook_event_name: 'PostToolUse',
    session_id: 's1',
    tool_input,
    tool_name,
  }
  return answer({ ...input, tool_response }, root, now)
}

function stop(now = NOW) {
  return JSON.stringify(
    answer({ hook_event_name: 'Stop', session_id: 's1' }, root, now) ??
      'allowed',
  )
}

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'thread-guard-'))
  root = join(base, 'repository', '.claude', 'worktrees', 'one')
  folder = join(base, 'dev-exchange-room', '.ask', 'copy', '2026-12-14-topic')
  mkdirSync(root, { recursive: true })
  mkdirSync(folder, { recursive: true })
  head()
  put('01-claude-code.md', 10)
  post(`${ROOM}ask_open`, { kind: 'copy' })
})

afterEach(() => rmSync(base, { force: true, recursive: true }))

describe('the thread guard', () => {
  it('holds nothing before anybody joins, except the pull request', () => {
    expect(pre('Edit', { file_path: '/a.ts' })).toBe('"allowed"')
    expect(stop()).toBe('"allowed"')
    expect(
      pre('Bash', { command: 'git push && gh pr create --fill' }),
    ).toContain('still open')
  })

  it('lets only the wait through while the other side writes', () => {
    put('arrival-chatgpt.md', 1)
    expect(pre('Read', { file_path: '/a.ts' })).toContain('ask_wait')
    expect(pre('Bash', { command: 'ls' })).toContain('ask_wait')
    expect(stop()).toContain('"decision":"block"')
    expect(pre(`${ROOM}ask_wait`, { id: 'abcd1234' })).toBe('"allowed"')
    expect(pre('AskUserQuestion')).toBe('"allowed"')
  })

  it('lets an answer be checked, and nothing built on it, until it is replied to or closed', () => {
    put('arrival-chatgpt.md', 2)
    put('02-chatgpt.md', 1)
    expect(pre('Grep', { pattern: 'x' })).toBe('"allowed"')
    expect(pre('Bash', { command: "sed -n '1,9p' a.ts | grep x" })).toBe(
      '"allowed"',
    )
    expect(pre('Write', { file_path: `${root}/tmp/copy/draft.md` })).toBe(
      '"allowed"',
    )
    expect(pre(`${ROOM}ask_close`, { id: 'abcd1234' })).toBe('"allowed"')
    for (const tool of [
      'Edit',
      'Write',
      'Agent',
      'mcp__ccd_turn__wrap_up',
      `${ROOM}ask_open`,
    ]) {
      expect(pre(tool, { file_path: '/a.ts' })).toContain('waits for you')
    }
    expect(pre('Bash', { command: 'git commit -m x' })).toContain(
      'waits for you',
    )
    expect(stop()).toContain('waits for you')
  })

  it('never lets an answer grow old enough to be ignored', () => {
    put('02-chatgpt.md', 600)
    expect(pre('Edit', { file_path: '/a.ts' })).toContain('waits for you')
  })

  it('asks the user after 30 minutes of silence, then lets go until somebody writes', () => {
    put('arrival-chatgpt.md', 5)
    const later = NOW - 5 * MINUTE + SILENCE_LIMIT
    expect(pre('Edit', {}, later - 1)).toContain('ask_wait')
    expect(pre('Edit', {}, later)).toContain('AskUserQuestion')
    expect(stop(later)).toContain('AskUserQuestion')
    post('AskUserQuestion', {}, later + 1)
    expect(pre('Edit', {}, later + 2)).toBe('"allowed"')
    put('02-chatgpt.md', -40)
    expect(pre('Edit', {}, later + 20 * MINUTE)).toContain('waits for you')
  })

  it('lets everything go once the thread is closed', () => {
    put('02-chatgpt.md', 1)
    head('closed: 2026-12-14T09:19:00.000Z\n')
    expect(pre('Bash', { command: 'gh pr create --fill' })).toBe('"allowed"')
    expect(stop()).toBe('"allowed"')
  })

  it('holds neither a subagent nor a session that has no thread', () => {
    put('02-chatgpt.md', 1)
    const call = {
      hook_event_name: 'PreToolUse',
      tool_input: {},
      tool_name: 'Edit',
    }
    expect(
      answer({ ...call, agent_id: 'a1', session_id: 's1' }, root, NOW),
    ).toBeNull()
    expect(answer({ ...call, session_id: 's2' }, root, NOW)).toBeNull()
  })

  it('follows a thread joined by a wait, and says when the room is not there', () => {
    put('02-chatgpt.md', 1)
    const joined = {
      session_id: 's2',
      tool_input: { id: 'abcd1234' },
      tool_name: `${ROOM}ask_wait`,
    }
    answer({ ...joined, hook_event_name: 'PostToolUse' }, root, NOW)
    const call = {
      hook_event_name: 'PreToolUse',
      session_id: 's2',
      tool_name: 'Edit',
    }
    expect(JSON.stringify(answer(call, root, NOW))).toContain('waits for you')
    expect(
      JSON.stringify(post(`${ROOM}ask_wait`, { id: 'unknown1' })),
    ).toContain('unknown1')
  })
})

describe('isReadingCommand', () => {
  it.each([
    "grep -n 'a|b' x.ts | head -3",
    'cat a.ts 2>/dev/null; git log --oneline -3',
    'gh issue view 12 --comments',
    'find . -name "*.ts"',
  ])('takes %s', (command) => expect(isReadingCommand(command)).toBe(true))

  it.each([
    'cat a > b',
    'git commit -m "x"',
    'echo $(rm a)',
    'find . -delete',
    'sed -i s/a/b/ x',
    'pnpm test',
    'ls && python3 edit.py',
  ])('refuses %s', (command) => expect(isReadingCommand(command)).toBe(false))
})
