import { execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  globSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, matchesGlob, relative } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

/** The rules of the repository and of every application, by their folder. */
const RULES = globSync([
  '.agents/rules/*/RULE.md',
  'apps/*/.agents/rules/*/RULE.md',
]).map((file) => dirname(file))

/** The globs a rule lists under `paths:`, or none. */
function pathsOf(rule: string): string[] {
  const [, frontmatter = ''] = readFileSync(`${rule}/RULE.md`, 'utf8').split(
    /^---$/m,
  )
  if (!/^paths:/m.test(frontmatter)) return []

  const [, list = ''] = frontmatter.split(/^paths:$/m)
  const paths = [...list.matchAll(/^ {2}- ["'](.+)["']$/gm)].map(
    (match) => match[1],
  )
  if (paths.length === 0)
    throw new Error(`${rule}: write paths: as a list of quoted globs`)
  return paths
}

/** Where `pnpm claude:link` puts the link to a rule. */
function linkOf(rule: string): string {
  const [folder, app] = rule.split('/')
  const base = folder === 'apps' ? `.claude/rules/${app}` : '.claude/rules'
  return `${base}/${basename(rule)}`
}

describe('the links to the rules', () => {
  it.each(RULES)('%s is linked exactly when it names its files', (rule) => {
    const link = linkOf(rule)
    const isLinked = lstatSync(link, { throwIfNoEntry: false }) !== undefined

    expect(isLinked).toBe(pathsOf(rule).length > 0)
    if (isLinked) expect(realpathSync(link)).toBe(realpathSync(rule))
  })

  it('no link is left without a rule', () => {
    const links = globSync(['.claude/rules/*', '.claude/rules/*/*']).filter(
      (path) => lstatSync(path).isSymbolicLink(),
    )

    expect(links.sort()).toEqual(
      RULES.filter((rule) => pathsOf(rule).length > 0)
        .map(linkOf)
        .sort(),
    )
  })

  it("Publikace's rules name every Remix app", () => {
    const remixApps = readdirSync('apps').filter((app) =>
      existsSync(`apps/${app}/remix.json`),
    )
    const rules = RULES.filter((rule) => rule.startsWith('apps/publikace/'))

    expect(remixApps).toContain('publikace')
    for (const rule of rules) {
      for (const app of remixApps) {
        const file = `apps/${app}/app/ui/invoice.test.tsx`
        const isNamed = pathsOf(rule).some((glob) => matchesGlob(file, glob))
        expect(isNamed, `${rule} for ${app}`).toBe(true)
      }
    }
  })
})

describe('link-claude.sh', () => {
  let root: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'link-claude-'))
    mkdirSync(join(root, 'scripts'))
    cpSync('scripts/link-claude.sh', join(root, 'scripts/link-claude.sh'))
  })

  afterEach(() => rmSync(root, { force: true, recursive: true }))

  function writeRule(rule: string, frontmatter: string) {
    mkdirSync(join(root, rule), { recursive: true })
    writeFileSync(join(root, rule, 'RULE.md'), `---\n${frontmatter}\n---\n`)
  }

  function link(): string {
    return execFileSync('sh', [join(root, 'scripts/link-claude.sh')], {
      encoding: 'utf8',
      stdio: 'pipe',
    })
  }

  /** The links under `.claude/rules/`, each with its target. */
  function links(): Record<string, string> {
    const folder = join(root, '.claude/rules')
    const paths = globSync([join(folder, '*'), join(folder, '*/*')])
    return Object.fromEntries(
      paths
        .filter((path) => lstatSync(path).isSymbolicLink())
        .map((path) => [relative(folder, path), readlinkSync(path)]),
    )
  }

  it('links the rules that name their files, once', () => {
    writeRule('.agents/rules/invoices', 'paths:\n  - "**/*.ts"')
    writeRule('.agents/rules/meetings', 'description: paths: in a sentence')
    writeRule('apps/shop/.agents/rules/prices', 'paths:\n  - "apps/shop/**"')

    link()

    expect(links()).toEqual({
      invoices: '../../.agents/rules/invoices',
      'shop/prices': '../../../apps/shop/.agents/rules/prices',
    })
    expect(link()).toBe('')
  })

  it('removes the link of a rule that is gone or names no files any more', () => {
    writeRule('.agents/rules/invoices', 'paths:\n  - "**/*.ts"')
    writeRule('apps/shop/.agents/rules/prices', 'paths:\n  - "apps/shop/**"')
    link()

    writeRule('.agents/rules/invoices', 'name: invoices')
    rmSync(join(root, 'apps/shop'), { recursive: true })
    link()

    expect(links()).toEqual({})
  })

  it('leaves a real folder and a link of somebody else alone', () => {
    writeRule('.agents/rules/invoices', 'paths:\n  - "**/*.ts"')
    mkdirSync(join(root, '.claude/rules/invoices'), { recursive: true })
    symlinkSync('../../elsewhere', join(root, '.claude/rules/mine'))

    link()

    expect(links()).toEqual({ mine: '../../elsewhere' })
  })

  it('does nothing where there are no agent files', () => {
    expect(link()).toBe('')
    expect(existsSync(join(root, '.claude'))).toBe(false)
  })
})
